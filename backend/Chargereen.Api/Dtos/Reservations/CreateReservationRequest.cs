using System.Text.Json.Serialization;
using Chargereen.Api.Common;

namespace Chargereen.Api.Dtos.Reservations;

internal sealed record CreateReservationRequest(Guid ChargerId, string? StartAt, decimal DurationHours)
{
    [JsonIgnore]
    public DateTimeOffset? StartUtc => UtcInstant.TryParse(StartAt, out var value) ? value : null;
}
