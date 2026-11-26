namespace Chargereen.Api.Models;

internal sealed class BookingSession
{
    public Guid Id { get; init; }
    public required string TokenHash { get; init; }
    public DateTimeOffset CreatedAt { get; init; }
}
