using Chargereen.Api.Common;
using Chargereen.Api.Dtos.CarbonIntensity;

namespace Chargereen.Api.Clients;

internal interface ICarbonIntensityClient
{
    Task<ServiceResult<GenerationInterval[]>> GetGenerationAsync(
        DateTimeOffset from, DateTimeOffset to, CancellationToken cancellationToken);
}
