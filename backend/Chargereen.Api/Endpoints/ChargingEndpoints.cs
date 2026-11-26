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
        group.MapGet("/optimal", async (string? hours, IChargingWindowService service, CancellationToken ct) =>
        {
            if (!int.TryParse(hours, NumberStyles.None, CultureInfo.InvariantCulture, out var duration)
                || duration is < 1 or > 6)
            {
                return Results.ValidationProblem(
                    new Dictionary<string, string[]> { ["hours"] = ["Enter a whole number of hours from 1 to 6."] },
                    extensions: new Dictionary<string, object?> { ["code"] = "invalid_duration" });
            }

            var result = await service.GetOptimalAsync(duration, ct);
            return result.ToHttpResult();
        })
        .WithName("GetOptimalChargingWindow")
        .Produces<OptimalChargingResponse>()
        .ProducesValidationProblem()
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);
    }
}
