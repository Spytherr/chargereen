using System.Globalization;
using System.Net;
using System.Text.Json;
using Chargereen.Api.Common;
using Chargereen.Api.Dtos.CarbonIntensity;
using Chargereen.Api.Models;
using Microsoft.Extensions.Caching.Hybrid;

namespace Chargereen.Api.Clients;

internal sealed class CarbonIntensityClient(
    HttpClient httpClient,
    HybridCache cache,
    StaleForecastStore staleStore,
    TimeProvider clock,
    ILogger<CarbonIntensityClient> logger)
    : ICarbonIntensityClient
{
    private static readonly HybridCacheEntryOptions CacheOptions = new()
    {
        Expiration = TimeSpan.FromMinutes(10),
        LocalCacheExpiration = TimeSpan.FromMinutes(10)
    };

    public async Task<ServiceResult<GenerationForecast>> GetGenerationAsync(
        ForecastPeriod period, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var path = $"generation/{FormatUtc(period.FromUtc)}/{FormatUtc(period.ToUtc)}";
        try
        {
            var forecast = await cache.GetOrCreateAsync(path,
                ct => FetchAsync(path, period, ct), CacheOptions, cancellationToken: cancellationToken);
            return ServiceResult<GenerationForecast>.Success(forecast);
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException ||
            (exception is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            if (staleStore.TryGet(path, out var stale))
            {
                logger.LogWarning(exception,
                    "Could not refresh generation data for {From} to {To}; serving stale forecast from {FetchedAt}",
                    period.FromUtc, period.ToUtc, stale.FetchedAt);
                return ServiceResult<GenerationForecast>.Success(stale);
            }

            logger.LogWarning(exception, "Could not read generation data for {From} to {To}", period.FromUtc, period.ToUtc);
            return ServiceResult<GenerationForecast>.ServiceUnavailable(
                "forecast_unavailable", "Generation data is unavailable.");
        }
    }

    private async ValueTask<GenerationForecast> FetchAsync(string path, ForecastPeriod period, CancellationToken ct)
    {
        using var response = await GetWithRetryAsync(path, ct);
        response.EnsureSuccessStatusCode();
        var payload = await response.Content.ReadFromJsonAsync<GenerationResponse>(ct);
        if (payload?.Data is null)
            throw new JsonException("Expected a generation data array.");

        var slots = GenerationNormalizer.Normalize(payload.Data, period, logger);
        var forecast = new GenerationForecast(slots, period.ExpectedSlots, clock.GetUtcNow());
        staleStore.Save(path, forecast);
        return forecast;
    }

    private async Task<HttpResponseMessage> GetWithRetryAsync(string path, CancellationToken ct)
    {
        var delay = TimeSpan.FromMilliseconds(250);
        try
        {
            var response = await httpClient.GetAsync(path, ct);
            var transient = response.StatusCode is HttpStatusCode.RequestTimeout or HttpStatusCode.TooManyRequests
                or HttpStatusCode.InternalServerError or HttpStatusCode.BadGateway
                or HttpStatusCode.ServiceUnavailable or HttpStatusCode.GatewayTimeout;
            if (!transient) return response;

            var retryAfter = response.Headers.RetryAfter;
            delay = retryAfter?.Delta ?? (retryAfter?.Date - clock.GetUtcNow()) ?? delay;
            if (delay > TimeSpan.FromSeconds(2)) return response;
            response.Dispose();
        }
        catch (HttpRequestException ex) when (ex.HttpRequestError is HttpRequestError.ConnectionError
            or HttpRequestError.NameResolutionError or HttpRequestError.ResponseEnded)
        {
            logger.LogDebug(ex, "Retrying generation request after a network error");
        }
        catch (OperationCanceledException ex) when (!ct.IsCancellationRequested)
        {
            logger.LogDebug(ex, "Retrying generation request after a timeout");
        }

        if (delay > TimeSpan.Zero) await Task.Delay(delay, clock, ct);
        return await httpClient.GetAsync(path, ct);
    }

    private static string FormatUtc(DateTimeOffset time) =>
        time.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm'Z'", CultureInfo.InvariantCulture);
}
