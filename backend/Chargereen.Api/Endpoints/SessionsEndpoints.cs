using Chargereen.Api.Dtos.Sessions;
using Chargereen.Api.Services;

namespace Chargereen.Api.Endpoints;

internal static class SessionsEndpoints
{
    public static void MapSessionsEndpoints(this IEndpointRouteBuilder routes)
    {
        routes.MapPost("/api/sessions", async (ISessionService service, HttpResponse response, CancellationToken ct) =>
        {
            response.Headers.CacheControl = "no-store";
            return Results.Json(await service.CreateAsync(ct), statusCode: StatusCodes.Status201Created);
        })
        .WithName("CreateBookingSession").WithTags("Sessions").RequireRateLimiting("write")
        .Produces<SessionResponse>(StatusCodes.Status201Created).ProducesProblem(StatusCodes.Status429TooManyRequests);
    }
}
