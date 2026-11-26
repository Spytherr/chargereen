using Chargereen.Api.Common;
using Chargereen.Api.Models;

namespace Chargereen.Api.Clients;

internal interface ICarbonIntensityClient
{
    Task<ServiceResult<GenerationForecast>> GetGenerationAsync(
        ForecastPeriod period, CancellationToken cancellationToken);
}
