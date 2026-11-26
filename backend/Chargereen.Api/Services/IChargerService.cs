using Chargereen.Api.Dtos.Chargers;

namespace Chargereen.Api.Services;

internal interface IChargerService
{
    Task<ChargerResponse[]> GetAllAsync(CancellationToken ct);
}
