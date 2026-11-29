using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Energy;
using Chargereen.Api.Services;

namespace Chargereen.Api.Endpoints;

internal static class EnergyEndpoints
{
    public static void MapEnergyEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/energy").WithTags("Energy");
        group.MapGet("/daily", async (IEnergyMixService service, CancellationToken ct) =>
        {
            var result = await service.GetDailyAsync(ct);
            return result.ToHttpResult();
        })
        .WithName("GetDailyEnergyMix")
        .Produces<DailyEnergyResponse>()
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);

        group.MapGet("/forecast", async (IEnergyMixService service, CancellationToken ct) =>
        {
            var result = await service.GetForecastAsync(ct);
            return result.ToHttpResult();
        })
        .WithName("GetEnergyForecast")
        .Produces<EnergyForecastResponse>()
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);
    }
}
