using Chargereen.Api.Common;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace Chargereen.Api.Endpoints;

public sealed record HealthResponse(string Status);

public static class HealthEndpoints
{
    public static void MapHealthEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapGet("/health", async (HealthCheckService checks, CancellationToken ct) =>
        {
            var report = await checks.CheckHealthAsync(ct);
            var result = report.Status == HealthStatus.Healthy
                ? ServiceResult<HealthResponse>.Success(new("healthy"))
                : ServiceResult<HealthResponse>.Failure(new(ErrorType.ServiceUnavailable,
                    "api_unavailable", "The API is unavailable."));
            return result.ToHttpResult();
        })
        .WithName("GetHealth")
        .WithTags("Health")
        .Produces<HealthResponse>()
        .ProducesProblem(StatusCodes.Status503ServiceUnavailable);
    }
}
