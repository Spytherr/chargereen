using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Charging;

namespace Chargereen.Api.Services;

internal interface IChargingWindowService
{
    Task<ServiceResult<OptimalChargingResponse>> GetOptimalAsync(
        int hours, Guid? chargerId, bool availableOnly, CancellationToken ct);
}
