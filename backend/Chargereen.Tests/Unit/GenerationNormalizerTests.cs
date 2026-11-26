using System.Text.Json;
using System.Text.Json.Nodes;
using Chargereen.Api.Clients;
using Chargereen.Api.Models;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Chargereen.Tests.Unit;

public class GenerationNormalizerTests
{
    private static readonly ForecastPeriod Day = ForecastPeriod.ForDay(new DateOnly(2026, 11, 24));

    private static JsonObject Slot(string from = "2026-11-24T00:00Z", string to = "2026-11-24T00:30Z")
    {
        var mix = new JsonArray();
        foreach (var fuel in new[] { "biomass", "coal", "imports", "gas", "nuclear", "other", "hydro", "solar", "wind" })
            mix.Add(new JsonObject { ["fuel"] = fuel, ["perc"] = fuel == "wind" ? 100 : 0 });

        return new JsonObject { ["from"] = from, ["to"] = to, ["generationmix"] = mix };
    }

    private static GenerationSlot[] Normalize(params JsonObject[] records) =>
        [.. GenerationNormalizer.Normalize(
            records.Select(record => JsonSerializer.SerializeToElement(record)).ToArray(),
            Day, NullLogger.Instance)];

    [Fact]
    public void Sorts_and_deduplicates_instants_without_filling_gaps()
    {
        var later = Slot("2026-11-24T01:30Z", "2026-11-24T02:00Z");
        var sameInstant = Slot("2026-11-24T02:30+01:00", "2026-11-24T03:00+01:00");
        var outside = Slot("2026-11-25T00:00Z", "2026-11-25T00:30Z");

        var slots = Normalize(later, outside, Slot(), sameInstant);

        Assert.Equal(new[] { Day.FromUtc, Day.FromUtc.AddMinutes(90) }, slots.Select(s => s.From));
    }

    [Theory]
    [InlineData("bad-date", "2026-11-24T00:30Z")]
    [InlineData("2026-11-24T00:00", "2026-11-24T00:30Z")]
    [InlineData("2026-11-24T00:15Z", "2026-11-24T00:45Z")]
    [InlineData("2026-11-24T00:00Z", "2026-11-24T01:00Z")]
    public void Rejects_unusable_interval_boundaries(string from, string to) =>
        Assert.Empty(Normalize(Slot(from, to)));

    [Theory]
    [InlineData(-1)]
    [InlineData(101)]
    [InlineData(50)] // Individually valid, but leaves the total at 50%.
    public void Invalid_percentages_only_disqualify_the_affected_interval(int percent)
    {
        var invalid = Slot();
        invalid["generationmix"]![8]!["perc"] = percent;
        var valid = Slot("2026-11-24T00:30Z", "2026-11-24T01:00Z");

        Assert.Equal(Day.FromUtc.AddMinutes(30), Assert.Single(Normalize(invalid, valid)).From);
    }

    [Fact]
    public void Missing_or_repeated_fuels_invalidate_a_slot_even_when_percentages_sum_to_100()
    {
        var missing = Slot();
        missing["generationmix"]!.AsArray().RemoveAt(1); // Omit coal, which had an explicit zero.
        var duplicate = Slot();
        duplicate["generationmix"]!.AsArray().Add(new JsonObject { ["fuel"] = "COAL", ["perc"] = 0 });

        Assert.Empty(Normalize(missing));
        Assert.Empty(Normalize(duplicate));
    }

    [Fact]
    public void Preserves_extra_fuels_and_rounded_percentages()
    {
        var slot = Slot();
        var mix = slot["generationmix"]!.AsArray();
        mix[8]!["perc"] = 97.2m;
        mix.Add(new JsonObject { ["fuel"] = "tidal", ["perc"] = 2.7m });

        var result = Assert.Single(Normalize(slot));
        Assert.Equal(2.7m, result.GenerationMix["tidal"]);
        Assert.Equal(97.2m, result.CleanEnergyPercentage);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void A_later_copy_cannot_revive_a_conflicting_or_malformed_interval(bool malformed)
    {
        var other = Slot();
        other["generationmix"]![8]!["perc"] = malformed ? JsonValue.Create("unknown") : JsonValue.Create(90);
        other["generationmix"]![3]!["perc"] = 10;

        Assert.Empty(Normalize(Slot(), other, Slot()));
        Assert.Empty(Normalize(other, Slot()));
    }
}
