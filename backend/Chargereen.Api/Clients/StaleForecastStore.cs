using System.Collections.Concurrent;
using Chargereen.Api.Models;

namespace Chargereen.Api.Clients;

internal sealed class StaleForecastStore(TimeProvider clock)
{
    private const int MaxEntries = 16;
    internal static readonly TimeSpan MaxStaleAge = TimeSpan.FromHours(6);

    private readonly ConcurrentDictionary<string, GenerationForecast> entries = new(StringComparer.Ordinal);

    public void Save(string key, GenerationForecast forecast)
    {
        if (forecast.Slots.Length == 0) return;

        entries[key] = forecast with { IsStale = false };
        if (entries.Count <= MaxEntries) return;

        var oldestKey = entries
            .OrderBy(pair => pair.Value.FetchedAt)
            .Select(pair => pair.Key)
            .FirstOrDefault();
        if (oldestKey is not null)
        {
            entries.TryRemove(oldestKey, out _);
        }
    }

    public bool TryGet(string key, out GenerationForecast forecast)
    {
        if (entries.TryGetValue(key, out var cached) &&
            clock.GetUtcNow() - cached.FetchedAt <= MaxStaleAge)
        {
            forecast = cached with { IsStale = true };
            return true;
        }

        forecast = null!;
        return false;
    }
}
