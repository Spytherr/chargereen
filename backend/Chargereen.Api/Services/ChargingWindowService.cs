using Chargereen.Api.Clients;
using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Charging;
using Chargereen.Api.Models;

namespace Chargereen.Api.Services;

internal sealed class ChargingWindowService(ICarbonIntensityClient client, TimeProvider clock) : IChargingWindowService
{
    public async Task<ServiceResult<OptimalChargingResponse>> GetOptimalAsync(int hours, CancellationToken ct)
    {
        var chargingPeriod = ForecastPeriod.ForCharging(clock);
        var forecast = await client.GetGenerationAsync(ForecastPeriod.ForEnergyMix(clock), ct);
        return forecast.Map(data => FindBestWindow(data, chargingPeriod, hours));
    }

    private static OptimalChargingResponse FindBestWindow(
        GenerationForecast forecast, ForecastPeriod period, int hours)
    {
        var slots = forecast.Slots
            .Where(slot => slot.From >= period.FromUtc && slot.To <= period.ToUtc)
            .ToArray();
        var requiredSlots = hours * 2;
        var start = 0;
        var sum = 0m;
        decimal? bestSum = null;
        DateTime? bestStart = null;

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

            if (end - start + 1 == requiredSlots && (bestSum is null || sum > bestSum))
            {
                bestSum = sum;
                bestStart = slots[start].From.UtcDateTime;
            }
        }

        return new OptimalChargingResponse(
            bestStart.HasValue ? "found" : "insufficientData", hours,
            bestStart, bestStart?.AddHours(hours), bestSum / requiredSlots,
            slots.Length, period.ExpectedSlots, false, forecast.FetchedAt.UtcDateTime);
    }
}
