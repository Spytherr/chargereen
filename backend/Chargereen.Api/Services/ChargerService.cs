using Chargereen.Api.Data;
using Chargereen.Api.Dtos.Chargers;
using Microsoft.EntityFrameworkCore;

namespace Chargereen.Api.Services;

internal sealed class ChargerService(ChargereenContext context) : IChargerService
{
    public Task<ChargerResponse[]> GetAllAsync(CancellationToken ct) =>
        context.Chargers.AsNoTracking()
            .OrderBy(charger => charger.Name).ThenBy(charger => charger.Id)
            .Select(charger => new ChargerResponse(charger.Id, charger.Name, charger.Location, charger.PowerKw))
            .ToArrayAsync(ct);
}
