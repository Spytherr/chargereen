using Chargereen.Api.Common;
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

    public async Task<ServiceResult<OccupiedInterval[]>> GetOccupancyAsync(
        Guid id, DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        if (!await context.Chargers.AnyAsync(c => c.Id == id, ct))
            return ServiceResult<OccupiedInterval[]>.NotFound("charger_not_found", "Charger not found.");

        var occupied = await context.Reservations.AsNoTracking()
            .Where(r => r.ChargerId == id && r.CancelledAt == null && r.StartAt < to && r.EndAt > from)
            .OrderBy(r => r.StartAt)
            .Select(r => new { r.StartAt, r.EndAt })
            .ToArrayAsync(ct);
        return ServiceResult<OccupiedInterval[]>.Success(occupied
            .Select(r => new OccupiedInterval(id, r.StartAt.UtcDateTime, r.EndAt.UtcDateTime)).ToArray());
    }

    public async Task<OccupiedInterval[]> GetAllOccupancyAsync(
        DateTimeOffset from, DateTimeOffset to, CancellationToken ct)
    {
        var occupied = await context.Reservations.AsNoTracking()
            .Where(r => r.CancelledAt == null && r.StartAt < to && r.EndAt > from)
            .OrderBy(r => r.StartAt)
            .Select(r => new { r.ChargerId, r.StartAt, r.EndAt })
            .ToArrayAsync(ct);
        return occupied
            .Select(r => new OccupiedInterval(r.ChargerId, r.StartAt.UtcDateTime, r.EndAt.UtcDateTime))
            .ToArray();
    }
}
