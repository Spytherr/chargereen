namespace Chargereen.Api.Models;

internal sealed class Reservation
{
    public Guid Id { get; init; }
    public Guid ChargerId { get; init; }
    public Guid SessionId { get; init; }
    public DateTimeOffset StartAt { get; init; }
    public DateTimeOffset EndAt { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset? CancelledAt { get; set; }
}
