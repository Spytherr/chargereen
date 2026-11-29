using Chargereen.Api.Clients;
using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Chargers;
using Chargereen.Api.Dtos.Charging;
using Chargereen.Api.Models;

namespace Chargereen.Api.Services;

internal sealed class ChargingWindowService(
    ICarbonIntensityClient client,
    TimeProvider clock,
    IChargerService? chargers = null) : IChargingWindowService
{
    public async Task<ServiceResult<OptimalChargingResponse>> GetOptimalAsync(
        int hours, Guid? chargerId, bool availableOnly, CancellationToken ct)
    {
        var chargingPeriod = ForecastPeriod.ForCharging(clock);
        var filterByAvailability = chargerId.HasValue || availableOnly;
        (Guid Id, string? Name)[] candidateChargers = [];
        Dictionary<Guid, OccupiedInterval[]> occupiedByCharger = [];
        string? requestedChargerName = null;

        if (chargerId.HasValue)
        {
            if (chargers is null)
                throw new InvalidOperationException("IChargerService is required when filtering by availability.");

            var occupancy = await chargers.GetOccupancyAsync(
                chargerId.Value, chargingPeriod.FromUtc, chargingPeriod.ToUtc, ct);
            if (!occupancy.IsSuccess)
                return ServiceResult<OptimalChargingResponse>.NotFound(
                    occupancy.Error!.Code, occupancy.Error.Message);

            var allChargers = await chargers.GetAllAsync(ct);
            requestedChargerName = allChargers.FirstOrDefault(c => c.Id == chargerId.Value)?.Name;
            candidateChargers = [(chargerId.Value, requestedChargerName)];
            occupiedByCharger[chargerId.Value] = occupancy.Data!;
        }
        else if (availableOnly)
        {
            if (chargers is null)
                throw new InvalidOperationException("IChargerService is required when filtering by availability.");

            var allChargers = await chargers.GetAllAsync(ct);
            var allOccupied = await chargers.GetAllOccupancyAsync(
                chargingPeriod.FromUtc, chargingPeriod.ToUtc, ct);
            candidateChargers = allChargers
                .OrderByDescending(c => c.PowerKw)
                .ThenBy(c => c.Name, StringComparer.Ordinal)
                .Select(c => (c.Id, (string?)c.Name))
                .ToArray();
            occupiedByCharger = allOccupied
                .GroupBy(o => o.ChargerId)
                .ToDictionary(g => g.Key, g => g.ToArray());
        }

        var forecast = await client.GetGenerationAsync(ForecastPeriod.ForEnergyMix(clock), ct);
        return forecast.Map(data => FindBestWindow(
            data, chargingPeriod, hours, filterByAvailability, chargerId, requestedChargerName,
            candidateChargers, occupiedByCharger));
    }

    private static OptimalChargingResponse FindBestWindow(
        GenerationForecast forecast,
        ForecastPeriod period,
        int hours,
        bool filterByAvailability,
        Guid? requestedChargerId,
        string? requestedChargerName,
        (Guid Id, string? Name)[] candidateChargers,
        Dictionary<Guid, OccupiedInterval[]> occupiedByCharger)
    {
        var slots = forecast.Slots
            .Where(slot => slot.From >= period.FromUtc && slot.To <= period.ToUtc)
            .ToArray();
        var requiredSlots = hours * 2;
        var start = 0;
        var sum = 0m;
        decimal? bestSum = null;
        DateTime? bestStart = null;
        Guid? bestChargerId = null;
        string? bestChargerName = null;
        var hasContinuousWindow = false;

        for (var end = 0; end < slots.Length; end++)
        {
            if (end > 0 && slots[end - 1].To != slots[end].From)
            {
                start = end;
                sum = 0;
            }

            sum += slots[end].CleanEnergyPercentage;
            if (end - start + 1 > requiredSlots)
            {
                sum -= slots[start].CleanEnergyPercentage;
                start++;
            }

            if (end - start + 1 == requiredSlots)
            {
                hasContinuousWindow = true;
                if (bestSum is null || sum > bestSum)
                {
                    var windowStart = slots[start].From.UtcDateTime;
                    var windowEnd = windowStart.AddHours(hours);
                    if (!filterByAvailability)
                    {
                        bestSum = sum;
                        bestStart = windowStart;
                    }
                    else if (FindFirstFreeCharger(candidateChargers, occupiedByCharger, windowStart, windowEnd) is { } freeCharger)
                    {
                        bestSum = sum;
                        bestStart = windowStart;
                        bestChargerId = freeCharger.Id;
                        bestChargerName = freeCharger.Name;
                    }
                }
            }
        }

        var status = bestStart.HasValue
            ? "found"
            : filterByAvailability && hasContinuousWindow
                ? "noAvailableWindow"
                : "insufficientData";

        return new OptimalChargingResponse(
            status, hours,
            bestStart, bestStart?.AddHours(hours), bestSum / requiredSlots,
            slots.Length, period.ExpectedSlots, forecast.IsStale, forecast.FetchedAt.UtcDateTime,
            bestStart.HasValue ? bestChargerId : requestedChargerId,
            bestStart.HasValue ? bestChargerName : requestedChargerName);
    }

    private static (Guid Id, string? Name)? FindFirstFreeCharger(
        (Guid Id, string? Name)[] candidates,
        Dictionary<Guid, OccupiedInterval[]> occupiedByCharger,
        DateTime windowStart,
        DateTime windowEnd)
    {
        foreach (var candidate in candidates)
        {
            if (!occupiedByCharger.TryGetValue(candidate.Id, out var occupied)
                || !OverlapsAny(occupied, windowStart, windowEnd))
            {
                return candidate;
            }
        }
        return null;
    }

    private static bool OverlapsAny(OccupiedInterval[] occupied, DateTime windowStart, DateTime windowEnd)
    {
        foreach (var booking in occupied)
        {
            if (booking.StartAt < windowEnd && booking.EndAt > windowStart)
                return true;
        }
        return false;
    }
}
