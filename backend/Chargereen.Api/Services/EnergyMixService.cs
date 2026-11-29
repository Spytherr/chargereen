using Chargereen.Api.Clients;
using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Energy;
using Chargereen.Api.Models;

namespace Chargereen.Api.Services;

internal sealed class EnergyMixService(ICarbonIntensityClient client, TimeProvider clock) : IEnergyMixService
{
    public async Task<ServiceResult<DailyEnergyResponse>> GetDailyAsync(CancellationToken ct)
    {
        var period = ForecastPeriod.ForEnergyMix(clock);
        var result = await client.GetGenerationAsync(period, ct);
        return result.Map(forecast =>
        {
            var days = Enumerable.Range(0, 3)
                .Select(offset => Summarize(forecast, period.FirstDay.AddDays(offset)))
                .ToArray();
            return new DailyEnergyResponse("Europe/London", forecast.FetchedAt.UtcDateTime, forecast.IsStale, days);
        });
    }

    public async Task<ServiceResult<EnergyForecastResponse>> GetForecastAsync(CancellationToken ct)
    {
        var period = ForecastPeriod.ForEnergyMix(clock);
        var result = await client.GetGenerationAsync(period, ct);
        return result.Map(forecast =>
        {
            var slots = forecast.Slots
                .Select(slot => new EnergyForecastSlot(
                    slot.From.UtcDateTime,
                    slot.To.UtcDateTime,
                    slot.GenerationMix,
                    slot.CleanEnergyPercentage))
                .ToArray();
            return new EnergyForecastResponse(
                "Europe/London",
                period.FromUtc.UtcDateTime,
                period.ToUtc.UtcDateTime,
                forecast.FetchedAt.UtcDateTime,
                forecast.IsStale,
                forecast.AvailableSlots,
                period.ExpectedSlots,
                slots);
        });
    }

    private static DailyEnergyMix Summarize(GenerationForecast forecast, DateOnly date)
    {
        var day = ForecastPeriod.ForDay(date);
        var slots = forecast.Slots.Where(slot => slot.From >= day.FromUtc && slot.From < day.ToUtc).ToArray();
        if (slots.Length == 0)
            return new(date, null, null, 0, day.ExpectedSlots, "unavailable");

        var mix = slots.SelectMany(slot => slot.GenerationMix)
            .GroupBy(share => share.Key)
            .ToDictionary(group => group.Key,
                group => group.Count() == slots.Length ? group.Average(share => share.Value) : (decimal?)null);

        return new(date, mix, slots.Average(slot => slot.CleanEnergyPercentage), slots.Length,
            day.ExpectedSlots, slots.Length == day.ExpectedSlots ? "complete" : "partial");
    }
}
