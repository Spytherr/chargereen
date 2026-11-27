using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Chargers;
using Chargereen.Api.Services;

namespace Chargereen.Api.Endpoints;

internal static class ChargersEndpoints
{
    public static void MapChargersEndpoints(this IEndpointRouteBuilder routes)
    {
        var chargers = routes.MapGroup("/api/chargers").WithTags("Chargers");
        chargers.MapGet("", (IChargerService service, CancellationToken ct) => service.GetAllAsync(ct))
            .WithName("GetChargers")
            .Produces<ChargerResponse[]>();

        chargers.MapGet("/{id:guid}/reservations", async (Guid id, string? from, string? to,
            IChargerService service, CancellationToken ct) =>
        {
            if (!UtcInstant.TryParse(from, out var start) || !UtcInstant.TryParse(to, out var end)
                || end <= start || end - start > TimeSpan.FromDays(43))
            {
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["range"] = ["Supply from and to with explicit offsets and a positive range of at most 43 days."]
                }, extensions: new Dictionary<string, object?> { ["code"] = "invalid_range" });
            }
            return (await service.GetOccupancyAsync(id, start, end, ct)).ToHttpResult();
        })
        .WithName("GetChargerOccupancy").Produces<OccupiedInterval[]>().ProducesValidationProblem().ProducesProblem(404);
    }
}
