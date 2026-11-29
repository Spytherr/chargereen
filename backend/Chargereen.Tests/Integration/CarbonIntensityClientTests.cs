using System.Net;
using System.Text;
using System.Text.Json;
using Chargereen.Api.Clients;
using Chargereen.Api.Common;
using Chargereen.Api.Models;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Chargereen.Tests.Integration;

public class CarbonIntensityClientTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly ForecastPeriod Day = ForecastPeriod.ForDay(new DateOnly(2026, 11, 24));
    private static readonly TimeSpan WaitLimit = TimeSpan.FromSeconds(5);
    private const string Empty = """{"data":[]}""";
    private readonly ForecastClock clock = new(Day.FromUtc.AddHours(12));

    [Fact]
    public async Task Reads_the_public_sample_and_excludes_the_preceding_half_hour()
    {
        var json = await ReadSample();
        var handler = new StubHandler((request, _) =>
        {
            Assert.Equal(HttpMethod.Get, request.Method);
            Assert.Equal("/generation/2026-11-24T00:00Z/2026-11-25T00:00Z", request.RequestUri!.AbsolutePath);
            return Task.FromResult(Json(json));
        });
        using var app = WithProvider(handler);

        var result = await Fetch(app);

        Assert.True(result.IsSuccess);
        var forecast = result.Data!;
        Assert.Equal(48, forecast.ExpectedSlots);
        Assert.Equal(1, forecast.AvailableSlots);
        Assert.Equal("partial", forecast.Coverage);
        Assert.Equal(clock.UtcNow, forecast.FetchedAt);
        var slot = Assert.Single(forecast.Slots);
        Assert.Equal(Day.FromUtc, slot.From);
        Assert.Equal(Day.FromUtc.AddMinutes(30), slot.To);
        Assert.Equal(65.2m, slot.CleanEnergyPercentage);
        Assert.Equal(0m, slot.GenerationMix["solar"]);
    }

    [Theory]
    [InlineData("{")]
    [InlineData("{}")]
    [InlineData("""{"data":null}""")]
    [InlineData("""{"data":{}}""")]
    public async Task Malformed_payload_is_reported_as_provider_failure_and_is_not_cached(string json)
    {
        var body = json;
        var handler = new StubHandler((_, _) => Task.FromResult(Json(body)));
        using var app = WithProvider(handler);

        AssertUnavailable(await Fetch(app));
        body = Empty;
        var recovered = await Fetch(app);

        Assert.True(recovered.IsSuccess);
        Assert.Equal("unavailable", recovered.Data!.Coverage);
        Assert.Empty(recovered.Data.Slots);
        Assert.Equal(2, handler.Calls);
    }

    [Theory]
    [InlineData(HttpStatusCode.BadRequest, 1)]
    [InlineData(HttpStatusCode.Unauthorized, 1)]
    [InlineData(HttpStatusCode.ServiceUnavailable, 2)]
    public async Task Retry_budget_depends_on_HTTP_status(HttpStatusCode status, int attempts)
    {
        var handler = new StubHandler((_, _) => Task.FromResult(new HttpResponseMessage(status)));
        using var app = WithProvider(handler);

        AssertUnavailable(await Fetch(app));
        Assert.Equal(attempts, handler.Calls);
    }

    [Fact]
    public async Task Complete_short_spring_day_has_46_available_intervals()
    {
        var day = ForecastPeriod.ForDay(new DateOnly(2026, 3, 29));
        using var sample = JsonDocument.Parse(await ReadSample());
        var mix = sample.RootElement.GetProperty("data")[1].GetProperty("generationmix");
        var start = new DateTimeOffset(2026, 3, 29, 0, 0, 0, TimeSpan.Zero);
        var intervals = Enumerable.Range(0, 46).Select(index => new
        {
            from = start.AddMinutes(30 * index),
            to = start.AddMinutes(30 * (index + 1)),
            generationmix = mix
        });
        var body = JsonSerializer.Serialize(new { data = intervals });
        using var app = WithProvider(new StubHandler((_, _) => Task.FromResult(Json(body))));

        var result = await Fetch(app, day);
        Assert.Equal("complete", result.Data!.Coverage);
        Assert.Equal(46, result.Data.AvailableSlots);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Upstream_timeout_is_retried_once(bool recovers)
    {
        var attempts = 0;
        var handler = new StubHandler((_, _) => Interlocked.Increment(ref attempts) == 1 || !recovers
            ? throw new TaskCanceledException("Upstream timeout")
            : Task.FromResult(Json(Empty)));
        using var app = WithProvider(handler);

        var result = await Fetch(app);
        if (recovers) Assert.True(result.IsSuccess);
        else AssertUnavailable(result);
        Assert.Equal(2, handler.Calls);
    }

    [Fact]
    public async Task Long_retry_after_is_respected_without_an_immediate_second_request()
    {
        var handler = new StubHandler((_, _) =>
        {
            var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
            response.Headers.RetryAfter = new(TimeSpan.FromMinutes(1));
            return Task.FromResult(response);
        });
        using var app = WithProvider(handler);

        AssertUnavailable(await Fetch(app));
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task Cache_is_scoped_to_the_UTC_range_and_expires_after_ten_minutes()
    {
        var available = true;
        var handler = new StubHandler((_, _) => Task.FromResult(available
            ? Json(Empty) : new HttpResponseMessage(HttpStatusCode.BadRequest)));
        using var app = WithProvider(handler);
        var first = (await Fetch(app)).Data!;
        clock.Advance(TimeSpan.FromMinutes(9));
        Assert.Equal(first.FetchedAt, (await Fetch(app)).Data!.FetchedAt);
        Assert.Equal(1, handler.Calls);

        await Fetch(app, ForecastPeriod.ForDay(new DateOnly(2026, 11, 25)));
        Assert.Equal(2, handler.Calls);
        clock.Advance(TimeSpan.FromMinutes(1));
        available = false;
        AssertUnavailable(await Fetch(app));
        Assert.Equal(3, handler.Calls);
    }

    [Fact]
    public async Task Serves_stale_non_empty_forecast_when_refresh_fails_until_stale_window_expires()
    {
        var sample = await ReadSample();
        var available = true;
        var handler = new StubHandler((_, _) => Task.FromResult(available
            ? Json(sample) : new HttpResponseMessage(HttpStatusCode.BadRequest)));
        using var app = WithProvider(handler);

        var initial = await Fetch(app);
        Assert.True(initial.IsSuccess);
        Assert.False(initial.Data!.IsStale);
        Assert.Single(initial.Data.Slots);

        clock.Advance(TimeSpan.FromMinutes(11));
        available = false;
        var stale = await Fetch(app);
        Assert.True(stale.IsSuccess);
        Assert.True(stale.Data!.IsStale);
        Assert.Equal(initial.Data.FetchedAt, stale.Data.FetchedAt);
        Assert.Single(stale.Data.Slots);

        clock.Advance(StaleForecastStore.MaxStaleAge);
        AssertUnavailable(await Fetch(app));
    }

    [Fact]
    public async Task Concurrent_callers_share_one_fetch_and_one_caller_can_leave()
    {
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new StubHandler(async (_, ct) =>
        {
            started.TrySetResult();
            await release.Task.WaitAsync(WaitLimit, ct);
            return Json(Empty);
        });
        using var app = WithProvider(handler);
        using var caller = new CancellationTokenSource();
        var leaving = Fetch(app, ct: caller.Token);
        await started.Task.WaitAsync(WaitLimit);
        var remaining = Fetch(app);
        try
        {
            caller.Cancel();
            await Assert.ThrowsAnyAsync<OperationCanceledException>(() => leaving.WaitAsync(WaitLimit));
        }
        finally { release.TrySetResult(); }

        Assert.True((await remaining.WaitAsync(WaitLimit)).IsSuccess);
        Assert.True((await Fetch(app)).IsSuccess);
        Assert.Equal(1, handler.Calls);
    }

    [Fact]
    public async Task Cancelling_the_only_waiter_stops_the_HTTP_request()
    {
        var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var stopped = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var handler = new StubHandler(async (_, ct) =>
        {
            started.TrySetResult();
            try { await Task.Delay(WaitLimit, ct); }
            catch (OperationCanceledException) when (ct.IsCancellationRequested)
            {
                stopped.TrySetResult();
                throw;
            }
            return Json(Empty);
        });
        using var app = WithProvider(handler);
        using var caller = new CancellationTokenSource();
        var pending = Fetch(app, ct: caller.Token);
        await started.Task.WaitAsync(WaitLimit);
        caller.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => pending.WaitAsync(WaitLimit));
        await stopped.Task.WaitAsync(WaitLimit);
        Assert.Equal(1, handler.Calls);
    }

    private WebApplicationFactory<Program> WithProvider(StubHandler handler) =>
        factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.AddSingleton<TimeProvider>(clock);
            services.Configure<MemoryCacheOptions>(options => options.Clock = clock);
            services.AddHttpClient(nameof(ICarbonIntensityClient)).ConfigurePrimaryHttpMessageHandler(() => handler);
        }));

    private static Task<ServiceResult<GenerationForecast>> Fetch(
        WebApplicationFactory<Program> app, ForecastPeriod? period = null, CancellationToken ct = default) =>
        app.Services.GetRequiredService<ICarbonIntensityClient>().GetGenerationAsync(period ?? Day, ct);

    private static void AssertUnavailable(ServiceResult<GenerationForecast> result)
    {
        Assert.False(result.IsSuccess);
        Assert.Null(result.Data);
        Assert.Equal(ErrorType.ServiceUnavailable, result.Error?.Type);
        Assert.Equal("forecast_unavailable", result.Error?.Code);
    }

    // Captured on 2026-11-26 from https://api.carbonintensity.org.uk/generation/2026-11-24T00:00Z/2026-11-24T00:30Z
    private static Task<string> ReadSample() => File.ReadAllTextAsync(
        Path.Combine(AppContext.BaseDirectory, "Fixtures", "generation-2026-11-24.json"));

    private static HttpResponseMessage Json(string body) => new(HttpStatusCode.OK)
    {
        Content = new StringContent(body, Encoding.UTF8, "application/json")
    };

    private sealed class StubHandler(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> respond)
        : HttpMessageHandler
    {
        private int calls;
        public int Calls => Volatile.Read(ref calls);

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Interlocked.Increment(ref calls);
            return respond(request, ct);
        }
    }
}
