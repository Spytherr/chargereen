using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Chargereen.Api.Clients;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Chargereen.Tests.Integration;

public class EnergyAndChargingEndpointsTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    private WebApplicationFactory<Program> WithProvider(Func<HttpRequestMessage, HttpResponseMessage> respond) =>
        factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
        {
            services.AddSingleton<TimeProvider>(new ForecastClock(new DateTimeOffset(2026, 11, 23, 12, 0, 0, TimeSpan.Zero)));
            services.AddHttpClient(nameof(ICarbonIntensityClient))
                .ConfigurePrimaryHttpMessageHandler(() => new ProviderHandler(respond));
        }));

    [Fact]
    public async Task Daily_returns_three_dates_coverage_and_nullable_percentages()
    {
        var sample = await ReadSample();
        using var app = WithProvider(request =>
        {
            Assert.Equal("/generation/2026-11-23T00:00Z/2026-11-26T00:00Z", request.RequestUri!.AbsolutePath);
            return Json(sample);
        });
        using var client = app.CreateClient();

        var body = await client.GetFromJsonAsync<JsonElement>("/api/energy/daily");

        Assert.Equal("Europe/London", body.GetProperty("timeZone").GetString());
        Assert.Equal("2026-11-23T12:00:00Z", body.GetProperty("fetchedAt").GetString());
        Assert.False(body.GetProperty("isStale").GetBoolean());
        var days = body.GetProperty("days").EnumerateArray().ToArray();
        Assert.Equal(new[] { "2026-11-23", "2026-11-24", "2026-11-25" }, days.Select(d => d.GetProperty("date").GetString()));
        Assert.Equal("partial", days[1].GetProperty("status").GetString());
        Assert.Equal(1, days[1].GetProperty("availableSlots").GetInt32());
        Assert.Equal(48, days[1].GetProperty("expectedSlots").GetInt32());
        Assert.Equal(40m, days[1].GetProperty("generationMix").GetProperty("wind").GetDecimal());
        Assert.Equal(65.2m, days[1].GetProperty("cleanEnergyPercentage").GetDecimal());
        Assert.Equal("unavailable", days[2].GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, days[2].GetProperty("cleanEnergyPercentage").ValueKind);
        Assert.Equal(JsonValueKind.Null, days[2].GetProperty("generationMix").ValueKind);
    }

    [Fact]
    public async Task Optimal_uses_an_ordered_deduplicated_forecast_for_tomorrow_and_the_next_day()
    {
        var data = JsonNode.Parse(await ReadSample())!["data"]!.AsArray();
        var later = data[1]!.DeepClone();
        later["from"] = "2026-11-24T00:30Z";
        later["to"] = "2026-11-24T01:00Z";
        data.Add(data[1]!.DeepClone());
        data.Insert(0, later);
        using var app = WithProvider(request =>
        {
            Assert.Equal("/generation/2026-11-23T00:00Z/2026-11-26T00:00Z", request.RequestUri!.AbsolutePath);
            return Json(data.Root.ToJsonString());
        });
        using var client = app.CreateClient();

        var body = await client.GetFromJsonAsync<JsonElement>("/api/charging/optimal?hours=1");

        Assert.Equal("found", body.GetProperty("status").GetString());
        Assert.Equal(1, body.GetProperty("durationHours").GetInt32());
        Assert.Equal("2026-11-24T00:00:00Z", body.GetProperty("startAt").GetString());
        Assert.Equal("2026-11-24T01:00:00Z", body.GetProperty("endAt").GetString());
        Assert.Equal(65.2m, body.GetProperty("cleanEnergyPercentage").GetDecimal());
        Assert.Equal(2, body.GetProperty("availableSlots").GetInt32());
        Assert.Equal(96, body.GetProperty("expectedSlots").GetInt32());
        Assert.Equal("2026-11-23T12:00:00Z", body.GetProperty("fetchedAt").GetString());
        Assert.False(body.GetProperty("isStale").GetBoolean());
    }

    [Fact]
    public async Task Daily_and_optimal_share_one_cached_provider_fetch()
    {
        var sample = await ReadSample();
        var calls = 0;
        using var app = WithProvider(request =>
        {
            Interlocked.Increment(ref calls);
            Assert.Equal("/generation/2026-11-23T00:00Z/2026-11-26T00:00Z", request.RequestUri!.AbsolutePath);
            return Json(sample);
        });
        using var client = app.CreateClient();

        using var daily = await client.GetAsync("/api/energy/daily");
        using var forecast = await client.GetAsync("/api/energy/forecast");
        using var optimal = await client.GetAsync("/api/charging/optimal?hours=1");

        Assert.Equal(HttpStatusCode.OK, daily.StatusCode);
        Assert.Equal(HttpStatusCode.OK, forecast.StatusCode);
        Assert.Equal(HttpStatusCode.OK, optimal.StatusCode);
        Assert.Equal(1, calls);

        var forecastBody = await forecast.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Europe/London", forecastBody.GetProperty("timeZone").GetString());
        Assert.Equal("2026-11-23T00:00:00Z", forecastBody.GetProperty("from").GetString());
        Assert.Equal("2026-11-26T00:00:00Z", forecastBody.GetProperty("to").GetString());
        Assert.Equal(2, forecastBody.GetProperty("availableSlots").GetInt32());
        Assert.Equal(144, forecastBody.GetProperty("expectedSlots").GetInt32());
        var slots = forecastBody.GetProperty("slots").EnumerateArray().ToArray();
        Assert.Equal(2, slots.Length);
        Assert.Equal("2026-11-23T23:30:00Z", slots[0].GetProperty("from").GetString());
        Assert.Equal(65.2m, slots[1].GetProperty("cleanEnergyPercentage").GetDecimal());
    }

    [Theory]
    [InlineData("?hours=2&chargerId=not-a-guid")]
    [InlineData("?hours=2&chargerId=00000000-0000-0000-0000-000000000000")]
    public async Task Invalid_charger_id_returns_field_error_before_fetching(string query)
    {
        using var app = WithProvider(_ => throw new InvalidOperationException("Unexpected provider request."));
        using var client = app.CreateClient();
        using var response = await client.GetAsync("/api/charging/optimal" + query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("invalid_charger", body.GetProperty("code").GetString());
        Assert.NotEmpty(body.GetProperty("errors").GetProperty("chargerId").EnumerateArray());
    }

    [Theory]
    [InlineData("?hours=2&availableOnly=maybe")]
    [InlineData("?hours=2&availableOnly=1")]
    public async Task Invalid_available_only_returns_field_error_before_fetching(string query)
    {
        using var app = WithProvider(_ => throw new InvalidOperationException("Unexpected provider request."));
        using var client = app.CreateClient();
        using var response = await client.GetAsync("/api/charging/optimal" + query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("invalid_availability_filter", body.GetProperty("code").GetString());
        Assert.NotEmpty(body.GetProperty("errors").GetProperty("availableOnly").EnumerateArray());
    }

    [Fact]
    public async Task Empty_forecast_returns_success_with_no_recommendation()
    {
        using var app = WithProvider(_ => Json("""{"data":[]}"""));
        using var client = app.CreateClient();
        using var response = await client.GetAsync("/api/charging/optimal?hours=6");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("insufficientData", body.GetProperty("status").GetString());
        Assert.Equal(0, body.GetProperty("availableSlots").GetInt32());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("startAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, body.GetProperty("endAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, body.GetProperty("cleanEnergyPercentage").ValueKind);
    }

    [Theory]
    [InlineData("")]
    [InlineData("?hours=")]
    [InlineData("?hours=0")]
    [InlineData("?hours=7")]
    [InlineData("?hours=1.5")]
    [InlineData("?hours=abc")]
    [InlineData("?hours=1&hours=2")]
    public async Task Invalid_duration_returns_field_error_before_fetching(string query)
    {
        using var app = WithProvider(_ => throw new InvalidOperationException("Unexpected provider request."));
        using var client = app.CreateClient();
        using var response = await client.GetAsync("/api/charging/optimal" + query);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("invalid_duration", body.GetProperty("code").GetString());
        Assert.NotEmpty(body.GetProperty("errors").GetProperty("hours").EnumerateArray());
    }

    [Theory]
    [InlineData("/api/energy/daily")]
    [InlineData("/api/energy/forecast")]
    [InlineData("/api/charging/optimal?hours=2")]
    public async Task Failed_forecast_returns_service_unavailable(string route)
    {
        using var app = WithProvider(_ => new HttpResponseMessage(HttpStatusCode.BadGateway));
        using var client = app.CreateClient();
        using var response = await client.GetAsync(route);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("forecast_unavailable", problem.GetProperty("code").GetString());
    }

    private static Task<string> ReadSample() => File.ReadAllTextAsync(
        Path.Combine(AppContext.BaseDirectory, "Fixtures", "generation-2026-11-24.json"));

    private static HttpResponseMessage Json(string json) => new(HttpStatusCode.OK)
    {
        Content = new StringContent(json, Encoding.UTF8, "application/json")
    };

    private sealed class ProviderHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct) =>
            Task.FromResult(respond(request));
    }
}
