using System.Text.Json;

namespace Chargereen.Api.Dtos.CarbonIntensity;

// Decode each record separately so a bad field in one interval cannot discard an entire day.
internal sealed record GenerationResponse(JsonElement[]? Data);

internal sealed record GenerationInterval(string? To, FuelShare?[]? GenerationMix);

internal sealed record FuelShare(string? Fuel, decimal? Perc);
