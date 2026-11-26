using System.Globalization;
using System.Text.Json;
using Chargereen.Api.Common;
using Chargereen.Api.Dtos.CarbonIntensity;

namespace Chargereen.Api.Clients;

internal sealed class CarbonIntensityClient(HttpClient httpClient, ILogger<CarbonIntensityClient> logger)
    : ICarbonIntensityClient
{
    public async Task<ServiceResult<GenerationInterval[]>> GetGenerationAsync(
        DateTimeOffset from, DateTimeOffset to, CancellationToken cancellationToken)
    {
        var path = $"generation/{FormatUtc(from)}/{FormatUtc(to)}";
        try
        {
            var response = await httpClient.GetFromJsonAsync<GenerationResponse>(path, cancellationToken);
            if (response?.Data is null)
                throw new JsonException("Expected a generation data array.");

            return ServiceResult<GenerationInterval[]>.Success(response.Data);
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException ||
            (exception is OperationCanceledException && !cancellationToken.IsCancellationRequested))
        {
            logger.LogWarning(exception, "Could not read generation data for {From} to {To}", from, to);
            return ServiceResult<GenerationInterval[]>.ServiceUnavailable(
                "forecast_unavailable", "Generation data is unavailable.");
        }
    }

    private static string FormatUtc(DateTimeOffset time) =>
        time.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm'Z'", CultureInfo.InvariantCulture);
}
