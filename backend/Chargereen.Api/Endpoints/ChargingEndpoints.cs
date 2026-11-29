using System.Globalization;
using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Charging;
using Chargereen.Api.Services;

namespace Chargereen.Api.Endpoints;

internal static class ChargingEndpoints
{
    public static void MapChargingEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/charging").WithTags("Charging");
        group.MapGet("/optimal", async (
            string? hours,
            string? chargerId,
            string? availableOnly,
            IChargingWindowService service,
            CancellationToken ct) =>
        {
            if (!int.TryParse(hours, NumberStyles.None, CultureInfo.InvariantCulture, out var duration)
                || duration is < 1 or > 6)
            {
                return Results.ValidationProblem(
                    new Dictionary<string, string[]> { ["hours"] = ["Enter a whole number of hours from 1 to 6."] },
                    extensions: new Dictionary<string, object?> { ["code"] = "invalid_duration" });
            }

            Guid? parsedChargerId = null;
            if (!string.IsNullOrWhiteSpace(chargerId))
            {
                if (!Guid.TryParse(chargerId, out var id) || id == Guid.Empty)
                {
                    return Results.ValidationProblem(
                        new Dictionary<string, string[]> { ["chargerId"] = ["Supply a valid charger identifier."] },
                        extensions: new Dictionary<string, object?> { ["code"] = "invalid_charger" });
                }
                parsedChargerId = id;
            }

            var parsedAvailableOnly = false;
            if (!string.IsNullOrWhiteSpace(availableOnly) && !bool.TryParse(availableOnly, out parsedAvailableOnly))
            {
                return Results.ValidationProblem(
                    new Dictionary<string, string[]> { ["availableOnly"] = ["Supply true or false for availableOnly."] },
                    extensions: new Dictionary<string, object?> { ["code"] = "invalid_availability_filter" });
            }

            var result = await service.GetOptimalAsync(duration, parsedChargerId, parsedAvailableOnly, ct);
            return result.ToHttpResult();
        })
        .WithName("GetOptimalChargingWindow")
        .Produces<OptimalChargingResponse>()
        .ProducesValidationProblem()
        .ProducesProblem(StatusCodes.Status404NotFound)
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);
    }
}
