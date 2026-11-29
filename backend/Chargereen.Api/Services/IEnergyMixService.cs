using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Energy;

namespace Chargereen.Api.Services;

internal interface IEnergyMixService
{
    Task<ServiceResult<DailyEnergyResponse>> GetDailyAsync(CancellationToken ct);
    Task<ServiceResult<EnergyForecastResponse>> GetForecastAsync(CancellationToken ct);
}
