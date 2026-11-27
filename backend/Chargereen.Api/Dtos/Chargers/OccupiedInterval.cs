namespace Chargereen.Api.Dtos.Chargers;

internal sealed record OccupiedInterval(Guid ChargerId, DateTime StartAt, DateTime EndAt);
