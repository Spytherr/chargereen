using Chargereen.Api.Models;
using Chargereen.Api.Dtos.Charging;
using Chargereen.Api.Services;
using Xunit;
using static Chargereen.Tests.Unit.SampleForecastClient;

namespace Chargereen.Tests.Unit;

public class ChargingWindowServiceTests
{
    private static readonly DateTimeOffset Tomorrow = new(2026, 11, 24, 0, 0, 0, TimeSpan.Zero);

    private static async Task<OptimalChargingResponse> Find(int hours, params GenerationSlot[] slots)
    {
        var clock = new ForecastClock(Tomorrow.AddHours(-12));
        var service = new ChargingWindowService(new SampleForecastClient(clock.UtcNow, slots), clock);
        return (await service.GetOptimalAsync(hours, default)).Data!;
    }

    [Theory]
    [InlineData(1, 31)]
    [InlineData(2, 29)]
    [InlineData(3, 27)]
    [InlineData(4, 25)]
    [InlineData(5, 23)]
    [InlineData(6, 21)]
    public async Task Chooses_best_window_of_requested_length(int hours, int expectedMean)
    {
        var slots = Enumerable.Range(0, 12).Select(i => Slot(Tomorrow.AddMinutes(i * 30), 10 + 2 * i));

        var result = await Find(hours, slots.ToArray());

        Assert.Equal("found", result.Status);
        Assert.Equal(hours, result.DurationHours);
        Assert.Equal(Tomorrow.UtcDateTime.AddHours(6 - hours), result.StartAt);
        Assert.Equal(Tomorrow.UtcDateTime.AddHours(6), result.EndAt);
        Assert.Equal((decimal)expectedMean, result.CleanEnergyPercentage);
    }

    [Fact]
    public async Task Compares_unrounded_scores_and_keeps_earliest_tie_across_midnight()
    {
        var midnight = Tomorrow.AddDays(1);
        var result = await Find(1, Slot(midnight.AddHours(-1), 89.99m), Slot(midnight.AddMinutes(-30), 90),
            Slot(midnight, 90), Slot(midnight.AddMinutes(30), 90));

        Assert.Equal(midnight.UtcDateTime.AddMinutes(-30), result.StartAt);
        Assert.Equal(midnight.UtcDateTime.AddMinutes(30), result.EndAt);
        Assert.Equal(90m, result.CleanEnergyPercentage);
    }

    [Fact]
    public async Task Ignores_outside_period_and_restarts_after_a_gap_even_for_a_zero_percent_window()
    {
        var end = Tomorrow.AddDays(2);
        var result = await Find(1, Slot(Tomorrow.AddMinutes(-30), 100), Slot(Tomorrow, 100),
            Slot(end.AddHours(-1), 0), Slot(end.AddMinutes(-30), 0), Slot(end, 100));

        Assert.Equal("found", result.Status);
        Assert.Equal(end.UtcDateTime.AddHours(-1), result.StartAt);
        Assert.Equal(end.UtcDateTime, result.EndAt);
        Assert.Equal(0m, result.CleanEnergyPercentage);
        Assert.Equal(3, result.AvailableSlots);
        Assert.Equal(96, result.ExpectedSlots);
    }

    [Fact]
    public async Task Repeated_London_hour_is_continuous_in_elapsed_time()
    {
        var start = new DateTimeOffset(2026, 10, 25, 0, 30, 0, TimeSpan.Zero);
        var clock = new ForecastClock(start.AddDays(-1));
        var client = new SampleForecastClient(clock.UtcNow, Slot(start, 70), Slot(start.AddMinutes(30), 90));

        var result = (await new ChargingWindowService(client, clock).GetOptimalAsync(1, default)).Data!;

        Assert.Equal(start.UtcDateTime, result.StartAt);
        Assert.Equal(start.UtcDateTime.AddHours(1), result.EndAt);
        Assert.Equal(80m, result.CleanEnergyPercentage);
        Assert.Equal(98, result.ExpectedSlots);
    }

    [Fact]
    public async Task Enough_half_hours_in_total_cannot_compensate_for_a_gap()
    {
        var result = await Find(1, Slot(Tomorrow, 100), Slot(Tomorrow.AddHours(1), 100));
        Assert.Equal("insufficientData", result.Status);
        Assert.Null(result.StartAt);
        Assert.Null(result.EndAt);
        Assert.Null(result.CleanEnergyPercentage);
    }
}
