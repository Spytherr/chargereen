using System.Collections.Immutable;
using System.Globalization;
using System.Text.Json;
using Chargereen.Api.Dtos.CarbonIntensity;
using Chargereen.Api.Models;

namespace Chargereen.Api.Clients;

internal static class GenerationNormalizer
{
    private static readonly string[] TimestampFormats =
    [
        "yyyy-MM-dd'T'HH:mm'Z'", "yyyy-MM-dd'T'HH:mmzzz",
        "yyyy-MM-dd'T'HH:mm:ss.FFFFFFF'Z'", "yyyy-MM-dd'T'HH:mm:ss.FFFFFFFzzz"
    ];

    public static ImmutableArray<GenerationSlot> Normalize(
        JsonElement[] records, ForecastPeriod period, ILogger logger)
    {
        // A null entry reserves an ambiguous or malformed slot so a later duplicate cannot revive it.
        var slots = new SortedDictionary<DateTimeOffset, GenerationSlot?>();
        var rejected = 0;
        foreach (var record in records)
        {
            if (record.ValueKind != JsonValueKind.Object || !record.TryGetProperty("from", out var start) ||
                start.ValueKind != JsonValueKind.String || !TryReadUtc(start.GetString(), out var from))
            {
                rejected++;
                continue;
            }

            if (from < period.FromUtc || from >= period.ToUtc) continue;

            var slot = ReadSlot(record, from);
            if (slot is null)
            {
                slots[from] = null;
                rejected++;
            }
            else if (!slots.TryAdd(from, slot) && slots[from] is { } previous &&
                     !previous.GenerationMix.SequenceEqual(slot.GenerationMix))
            {
                slots[from] = null;
                rejected++;
            }
        }

        if (rejected > 0)
            logger.LogWarning("Rejected {Count} invalid or conflicting generation records for {From} to {To}",
                rejected, period.FromUtc, period.ToUtc);

        return [.. slots.Values.OfType<GenerationSlot>()];
    }

    private static GenerationSlot? ReadSlot(JsonElement record, DateTimeOffset from)
    {
        GenerationInterval? interval;
        try
        {
            interval = record.Deserialize<GenerationInterval>(JsonSerializerOptions.Web);
        }
        catch (JsonException)
        {
            return null;
        }

        if (interval?.GenerationMix is null || !TryReadUtc(interval.To, out var to) ||
            from.Ticks % ForecastPeriod.SlotDuration.Ticks != 0 || to - from != ForecastPeriod.SlotDuration)
            return null;

        var mix = ImmutableSortedDictionary.CreateBuilder<string, decimal>(StringComparer.Ordinal);
        foreach (var share in interval.GenerationMix)
        {
            if (share?.Perc is not decimal percent || percent is < 0 or > 100 ||
                string.IsNullOrWhiteSpace(share.Fuel) || !mix.TryAdd(share.Fuel.Trim().ToLowerInvariant(), percent))
                return null;
        }

        // National figures are reported to one decimal place. Preserve rounding and explicit zeroes.
        if (!EnergySources.NationalMix.All(mix.ContainsKey) ||
            Math.Abs(mix.Values.Sum() - 100m) > mix.Count * 0.05m)
            return null;

        return new GenerationSlot(from, to, mix.ToImmutable());
    }

    private static bool TryReadUtc(string? text, out DateTimeOffset value) =>
        DateTimeOffset.TryParseExact(text, TimestampFormats, CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out value);
}
