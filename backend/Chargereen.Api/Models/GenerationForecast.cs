using System.Collections.Immutable;
using System.ComponentModel;

namespace Chargereen.Api.Models;

[ImmutableObject(true)]
internal sealed record GenerationForecast(
    ImmutableArray<GenerationSlot> Slots, int ExpectedSlots, DateTimeOffset FetchedAt, bool IsStale = false)
{
    public int AvailableSlots => Slots.Length;
    public string Coverage => AvailableSlots == 0 ? "unavailable" :
        AvailableSlots == ExpectedSlots ? "complete" : "partial";
}

internal sealed record GenerationSlot(
    DateTimeOffset From, DateTimeOffset To, ImmutableSortedDictionary<string, decimal> GenerationMix)
{
    public decimal CleanEnergyPercentage => EnergySources.Clean.Sum(source => GenerationMix[source]);
}
