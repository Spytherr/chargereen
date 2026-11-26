using System.Collections.Immutable;

namespace Chargereen.Api.Models;

internal static class EnergySources
{
    public static readonly ImmutableArray<string> Clean = ["biomass", "nuclear", "hydro", "wind", "solar"];
    public static readonly ImmutableArray<string> NationalMix = [.. Clean, "gas", "coal", "imports", "other"];
}
