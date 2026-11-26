namespace Chargereen.Api.Dtos.Energy;

internal sealed record DailyEnergyResponse(
    string TimeZone, DateTime FetchedAt, bool IsStale, DailyEnergyMix[] Days);

internal sealed record DailyEnergyMix(
    DateOnly Date,
    IReadOnlyDictionary<string, decimal?>? GenerationMix,
    decimal? CleanEnergyPercentage,
    int AvailableSlots,
    int ExpectedSlots,
    string Status);
