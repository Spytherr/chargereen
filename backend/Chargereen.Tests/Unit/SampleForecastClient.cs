using System.Collections.Immutable;
using Chargereen.Api.Clients;
using Chargereen.Api.Common;
using Chargereen.Api.Models;

namespace Chargereen.Tests.Unit;

// Supplies the sorted, in-range half-hours that the production client guarantees.
internal sealed class SampleForecastClient(DateTimeOffset fetchedAt, params GenerationSlot[] slots)
    : ICarbonIntensityClient
{
    public Task<ServiceResult<GenerationForecast>> GetGenerationAsync(ForecastPeriod period, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        var inRange = slots.Where(s => s.From >= period.FromUtc && s.To <= period.ToUtc).OrderBy(s => s.From);
        var forecast = new GenerationForecast([.. inRange], period.ExpectedSlots, fetchedAt);
        return Task.FromResult(ServiceResult<GenerationForecast>.Success(forecast));
    }

    public static GenerationSlot Slot(DateTimeOffset from, decimal wind)
    {
        var mix = new Dictionary<string, decimal>
        {
            ["wind"] = wind, ["solar"] = 0, ["nuclear"] = 0, ["hydro"] = 0, ["biomass"] = 0,
            ["gas"] = 100 - wind, ["imports"] = 0, ["coal"] = 0, ["other"] = 0
        };
        return new GenerationSlot(from, from.AddMinutes(30), mix.ToImmutableSortedDictionary());
    }
}
