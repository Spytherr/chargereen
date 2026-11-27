namespace Chargereen.Api.Dtos.Reservations;

internal sealed record ReservationResponse(
    Guid Id, Guid ChargerId, string ChargerName, DateTime StartAt, DateTime EndAt, int DurationHours, string Status);
