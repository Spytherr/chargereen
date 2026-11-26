using Chargereen.Api.Services;
using Xunit;
using static Chargereen.Tests.Unit.SampleForecastClient;

namespace Chargereen.Tests.Unit;

public class EnergyMixServiceTests
{
    [Fact]
    public async Task Uses_available_half_hours_for_each_fuel_and_groups_by_London_date()
    {
        // London midnight at the start of the autumn clock change is 23:00 UTC.
        var midnight = new DateTimeOffset(2026, 10, 24, 23, 0, 0, TimeSpan.Zero);
        var clock = new ForecastClock(midnight.AddHours(-1));
        var first = Slot(midnight.AddHours(-1), 20);
        first = first with { GenerationMix = first.GenerationMix
            .SetItem("solar", 10).SetItem("nuclear", 15).SetItem("hydro", 5).SetItem("biomass", 2)
            .SetItem("imports", 6).SetItem("coal", 4).SetItem("other", 3).SetItem("tidal", 1).SetItem("gas", 34) };
        var second = Slot(midnight.AddMinutes(-30), 80);
        var longDay = Enumerable.Range(0, 50).Select(i => Slot(midnight.AddMinutes(i * 30), 0));
        var client = new SampleForecastClient(clock.UtcNow, [first, second, .. longDay]);

        var result = await new EnergyMixService(client, clock).GetDailyAsync(default);

        var days = result.Data!.Days;
        Assert.Equal(new[] { new DateOnly(2026, 10, 24), new(2026, 10, 25), new(2026, 10, 26) },
            days.Select(day => day.Date));
        Assert.Equal(("partial", 2, 48), (days[0].Status, days[0].AvailableSlots, days[0].ExpectedSlots));
        Assert.Equal(66m, days[0].CleanEnergyPercentage); // (52 + 80) / 2
        var mix = days[0].GenerationMix!;
        Assert.Equal(50m, mix["wind"]);
        Assert.Equal(5m, mix["solar"]);
        Assert.Equal(7.5m, mix["nuclear"]);
        Assert.Equal(2.5m, mix["hydro"]);
        Assert.Equal(1m, mix["biomass"]);
        Assert.Equal(27m, mix["gas"]);
        Assert.Equal(3m, mix["imports"]);
        Assert.Equal(2m, mix["coal"]);
        Assert.Equal(1.5m, mix["other"]);
        Assert.Null(mix["tidal"]);
        Assert.Equal(("complete", 50, 50), (days[1].Status, days[1].AvailableSlots, days[1].ExpectedSlots));
        Assert.Equal(0m, days[1].CleanEnergyPercentage);
        Assert.Equal(("unavailable", 0, 48), (days[2].Status, days[2].AvailableSlots, days[2].ExpectedSlots));
        Assert.Null(days[2].GenerationMix);
        Assert.Null(days[2].CleanEnergyPercentage);
    }
}
