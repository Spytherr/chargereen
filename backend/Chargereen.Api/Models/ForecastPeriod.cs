namespace Chargereen.Api.Models;

// Whole UK calendar days, expressed as a half-open UTC range
internal sealed class ForecastPeriod
{
    private static readonly TimeZoneInfo London = TimeZoneInfo.FindSystemTimeZoneById("Europe/London");
    internal static readonly TimeSpan SlotDuration = TimeSpan.FromMinutes(30);

    private ForecastPeriod(DateOnly firstDay, int days)
    {
        FirstDay = firstDay;
        FromUtc = LondonMidnightUtc(firstDay);
        ToUtc = LondonMidnightUtc(firstDay.AddDays(days));
    }

    public DateOnly FirstDay { get; }
    public DateTimeOffset FromUtc { get; }
    public DateTimeOffset ToUtc { get; }
    public int ExpectedSlots => (int)((ToUtc - FromUtc).Ticks / SlotDuration.Ticks);

    public static ForecastPeriod ForDay(DateOnly londonDate) => new(londonDate, 1);
    public static ForecastPeriod ForEnergyMix(TimeProvider clock) => new(TodayInLondon(clock), 3);
    public static ForecastPeriod ForCharging(TimeProvider clock) => new(TodayInLondon(clock).AddDays(1), 2);

    private static DateOnly TodayInLondon(TimeProvider clock) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), London).DateTime);

    private static DateTimeOffset LondonMidnightUtc(DateOnly date) =>
        TimeZoneInfo.ConvertTimeToUtc(date.ToDateTime(TimeOnly.MinValue), London);
}
