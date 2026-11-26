using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Charging;

namespace Chargereen.Api.Services;

internal interface IChargingWindowService
{
    Task<ServiceResult<OptimalChargingResponse>> GetOptimalAsync(int hours, CancellationToken ct);
}
