namespace Chargereen.Api.Dtos.CarbonIntensity;

internal sealed record GenerationResponse(GenerationInterval[]? Data);

internal sealed record GenerationInterval(string? From, string? To, FuelShare[]? GenerationMix);

internal sealed record FuelShare(string? Fuel, decimal? Perc);
