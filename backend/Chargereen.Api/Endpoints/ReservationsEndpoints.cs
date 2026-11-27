using System.Security.Claims;
using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Reservations;
using Chargereen.Api.Filters;
using Chargereen.Api.Services;

namespace Chargereen.Api.Endpoints;

internal static class ReservationsEndpoints
{
    public static void MapReservationsEndpoints(this IEndpointRouteBuilder routes)
    {
        var group = routes.MapGroup("/api/reservations").WithTags("Reservations").RequireAuthorization();

        group.MapPost("", async (CreateReservationRequest request, ClaimsPrincipal user, IReservationService service, CancellationToken ct) =>
        {
            var result = await service.CreateAsync(SessionId(user), request, ct);
            return result.ToCreatedHttpResult("GetReservation", r => new { id = r.Id });
        })
        .WithName("CreateReservation").AddEndpointFilter<ValidationFilter<CreateReservationRequest>>()
        .RequireRateLimiting("write").Produces<ReservationResponse>(StatusCodes.Status201Created)
        .ProducesValidationProblem().ProducesProblem(401).ProducesProblem(404).ProducesProblem(409).ProducesProblem(429);

        group.MapGet("", (ClaimsPrincipal user, IReservationService service, CancellationToken ct) =>
            service.GetAllAsync(SessionId(user), ct))
            .WithName("GetOwnReservations").Produces<ReservationResponse[]>().ProducesProblem(401);

        group.MapGet("/{id:guid}", async (Guid id, ClaimsPrincipal user, IReservationService service, CancellationToken ct) =>
            (await service.GetAsync(SessionId(user), id, ct)).ToHttpResult())
            .WithName("GetReservation").Produces<ReservationResponse>().ProducesProblem(401).ProducesProblem(404);

        group.MapDelete("/{id:guid}", async (Guid id, ClaimsPrincipal user, IReservationService service, CancellationToken ct) =>
            (await service.CancelAsync(SessionId(user), id, ct)).ToHttpResult())
            .WithName("CancelReservation").RequireRateLimiting("write").Produces(StatusCodes.Status204NoContent)
            .ProducesProblem(401).ProducesProblem(404).ProducesProblem(409).ProducesProblem(429);
    }

    private static Guid SessionId(ClaimsPrincipal user) => Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
}
