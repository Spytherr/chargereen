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
    }
}
