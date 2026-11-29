namespace Chargereen.Api.Dtos.Energy;

internal sealed record EnergyForecastResponse(
    string TimeZone,
    DateTime From,
    DateTime To,
    DateTime FetchedAt,
    bool IsStale,
    int AvailableSlots,
    int ExpectedSlots,
    EnergyForecastSlot[] Slots);

internal sealed record EnergyForecastSlot(
    DateTime From,
    DateTime To,
    IReadOnlyDictionary<string, decimal> GenerationMix,
    decimal CleanEnergyPercentage);
