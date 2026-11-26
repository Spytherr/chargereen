using System.Globalization;
using Chargereen.Api.Models;
using Xunit;

namespace Chargereen.Tests.Unit;

public class ForecastPeriodTests
{
    [Theory]
    [InlineData("2026-03-29", "2026-03-29T00:00Z", "2026-03-29T23:00Z", 46)]
    [InlineData("2026-10-25", "2026-10-24T23:00Z", "2026-10-26T00:00Z", 50)]
    [InlineData("2026-12-31", "2026-12-31T00:00Z", "2027-01-01T00:00Z", 48)]
    public void Day_uses_consecutive_London_midnights(string date, string start, string end, int slots)
    {
        var day = ForecastPeriod.ForDay(DateOnly.ParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture));

        Assert.Equal(Instant(start), day.FromUtc);
        Assert.Equal(Instant(end), day.ToUtc);
        Assert.Equal(TimeSpan.Zero, day.FromUtc.Offset);
        Assert.Equal(TimeSpan.Zero, day.ToUtc.Offset);
        Assert.Equal(slots, day.ExpectedSlots);
    }

    [Fact]
    public void Mix_starts_today_and_charging_tomorrow_even_when_UTC_is_still_yesterday()
    {
        var clock = new ForecastClock(Instant("2026-10-23T23:10Z"));
        var mix = ForecastPeriod.ForEnergyMix(clock);
        var charging = ForecastPeriod.ForCharging(clock);

        Assert.Equal(Instant("2026-10-23T23:00Z"), mix.FromUtc);
        Assert.Equal(Instant("2026-10-24T23:00Z"), charging.FromUtc);
        Assert.Equal(Instant("2026-10-27T00:00Z"), mix.ToUtc);
        Assert.Equal(mix.ToUtc, charging.ToUtc);
        Assert.Equal(146, mix.ExpectedSlots);
        Assert.Equal(98, charging.ExpectedSlots);
    }

    private static DateTimeOffset Instant(string value) => DateTimeOffset.Parse(value, CultureInfo.InvariantCulture);
}
