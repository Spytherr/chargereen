using Chargereen.Api.Common;
using Chargereen.Api.Data;
using Chargereen.Api.Dtos.Reservations;
using Chargereen.Api.Models;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Chargereen.Api.Services;

internal sealed class ReservationService(ChargereenContext context, TimeProvider clock) : IReservationService
{
    public async Task<ServiceResult<ReservationResponse>> CreateAsync(Guid sessionId, CreateReservationRequest request, CancellationToken ct)
    {
        // Match PostgreSQL's microsecond precision before comparing and persisting timestamps.
        var now = TruncateToMicroseconds(clock.GetUtcNow());
        var start = TruncateToMicroseconds(request.StartUtc!.Value);
        if (start < now)
            return ServiceResult<ReservationResponse>.Invalid("start_in_past", "The reservation must start now or in the future.");

        var duration = TimeSpan.FromHours((int)request.DurationHours);
        if (start > DateTimeOffset.MaxValue - duration)
            return ServiceResult<ReservationResponse>.Invalid("invalid_start", "The reservation end is out of range.");

        await using var transaction = await context.Database.BeginTransactionAsync(ct);
        // Serialize competing inserts for this charger before they reach the GiST exclusion constraint.
        var chargerName = await context.Chargers
            .FromSql($"SELECT * FROM chargers WHERE id = {request.ChargerId} FOR NO KEY UPDATE")
            .Select(c => c.Name).SingleOrDefaultAsync(ct);
        if (chargerName is null)
            return ServiceResult<ReservationResponse>.NotFound("charger_not_found", "Charger not found.");

        var reservation = new Reservation
        {
            SessionId = sessionId, ChargerId = request.ChargerId,
            StartAt = start, EndAt = start + duration, CreatedAt = now
        };
        context.Reservations.Add(reservation);
        try
        {
            await context.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.ExclusionViolation, ConstraintName: "no_overlapping_reservations" })
        {
            return ServiceResult<ReservationResponse>.Conflict("reservation_conflict", "This charger is already reserved for that time.");
        }
        var response = new ReservationRow(reservation.Id, reservation.ChargerId, chargerName,
            reservation.StartAt, reservation.EndAt, null).ToResponse(clock.GetUtcNow());
        return ServiceResult<ReservationResponse>.Success(response);
    }

    public async Task<ReservationResponse[]> GetAllAsync(Guid sessionId, CancellationToken ct)
    {
        var rows = await OwnReservations(sessionId).ToArrayAsync(ct);
        var now = clock.GetUtcNow();
        return rows.Select(r => r.ToResponse(now)).ToArray();
    }

    public async Task<ServiceResult<ReservationResponse>> GetAsync(Guid sessionId, Guid id, CancellationToken ct)
    {
        var reservation = await OwnReservations(sessionId, id).SingleOrDefaultAsync(ct);
        return reservation is null
            ? ServiceResult<ReservationResponse>.NotFound("reservation_not_found", "Reservation not found.")
            : ServiceResult<ReservationResponse>.Success(reservation.ToResponse(clock.GetUtcNow()));
    }

    private IQueryable<ReservationRow> OwnReservations(Guid sessionId, Guid? id = null)
    {
        var reservations = context.Reservations.AsNoTracking().Where(r => r.SessionId == sessionId);
        if (id.HasValue) reservations = reservations.Where(r => r.Id == id.Value);
        return from r in reservations
               join c in context.Chargers on r.ChargerId equals c.Id
               orderby r.StartAt, r.Id
               select new ReservationRow(r.Id, r.ChargerId, c.Name, r.StartAt, r.EndAt, r.CancelledAt);
    }

    private sealed record ReservationRow(Guid Id, Guid ChargerId, string Name, DateTimeOffset StartAt,
        DateTimeOffset EndAt, DateTimeOffset? CancelledAt)
    {
        public ReservationResponse ToResponse(DateTimeOffset now)
        {
            var status = CancelledAt.HasValue ? "cancelled" : EndAt <= now ? "completed" :
                StartAt <= now ? "inProgress" : "upcoming";
            return new ReservationResponse(Id, ChargerId, Name, StartAt.UtcDateTime, EndAt.UtcDateTime,
                (int)(EndAt - StartAt).TotalHours, status);
        }
    }

    public async Task<ServiceResult> CancelAsync(Guid sessionId, Guid id, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var own = context.Reservations.Where(r => r.SessionId == sessionId && r.Id == id);
        var changed = await own.Where(r => r.CancelledAt == null && r.EndAt > now)
            .ExecuteUpdateAsync(update => update.SetProperty(r => r.CancelledAt, now), ct);
        if (changed != 0) return ServiceResult.Success();

        var existing = await own.Select(r => new { r.CancelledAt }).SingleOrDefaultAsync(ct);
        if (existing is null) return ServiceResult.NotFound("reservation_not_found", "Reservation not found.");
        return existing.CancelledAt.HasValue ? ServiceResult.Success()
            : ServiceResult.Conflict("reservation_completed", "A completed reservation cannot be cancelled.");
    }

    public async Task<ServiceResult> DeleteFinishedAsync(Guid sessionId, Guid id, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var own = context.Reservations.Where(r => r.SessionId == sessionId && r.Id == id);
        var deleted = await own.Where(r => r.CancelledAt != null || r.EndAt <= now)
            .ExecuteDeleteAsync(ct);
        if (deleted != 0) return ServiceResult.Success();

        var exists = await own.AnyAsync(ct);
        return exists
            ? ServiceResult.Conflict("reservation_active", "Only cancelled or completed reservations can be deleted.")
            : ServiceResult.NotFound("reservation_not_found", "Reservation not found.");
    }

    private static DateTimeOffset TruncateToMicroseconds(DateTimeOffset value) =>
        value.AddTicks(-(value.Ticks % TimeSpan.TicksPerMicrosecond));
}
