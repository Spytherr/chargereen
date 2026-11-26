namespace Chargereen.Api.Dtos.Charging;

internal sealed record OptimalChargingResponse(
    string Status,
    int DurationHours,
    DateTime? StartAt,
    DateTime? EndAt,
    decimal? CleanEnergyPercentage,
    int AvailableSlots,
    int ExpectedSlots,
    bool IsStale,
    DateTime FetchedAt);
