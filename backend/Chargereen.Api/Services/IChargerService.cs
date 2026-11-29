using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Chargers;

namespace Chargereen.Api.Services;

internal interface IChargerService
{
    Task<ChargerResponse[]> GetAllAsync(CancellationToken ct);
    Task<ServiceResult<OccupiedInterval[]>> GetOccupancyAsync(Guid id, DateTimeOffset from, DateTimeOffset to, CancellationToken ct);
    Task<OccupiedInterval[]> GetAllOccupancyAsync(DateTimeOffset from, DateTimeOffset to, CancellationToken ct);
}
