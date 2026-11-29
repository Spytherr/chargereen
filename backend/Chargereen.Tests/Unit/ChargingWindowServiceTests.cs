using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Chargers;
using Chargereen.Api.Dtos.Charging;
using Chargereen.Api.Models;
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
        return (await service.GetOptimalAsync(hours, null, false, default)).Data!;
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

        var result = (await new ChargingWindowService(client, clock).GetOptimalAsync(1, null, false, default)).Data!;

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

    [Fact]
    public async Task Charger_filter_skips_overlapping_bookings_including_non_half_hour_offsets_and_allows_adjacent()
    {
        var chargerId = Guid.NewGuid();
        var clock = new ForecastClock(Tomorrow.AddHours(-12));
        var slots = new[]
        {
            Slot(Tomorrow, 95), Slot(Tomorrow.AddMinutes(30), 95),
            Slot(Tomorrow.AddHours(1), 90), Slot(Tomorrow.AddMinutes(90), 90),
            Slot(Tomorrow.AddHours(2), 80), Slot(Tomorrow.AddMinutes(150), 80)
        };
        // Booking from 00:15 to 01:30 blocks 00:00-01:00, 00:30-01:30, and 01:00-02:00,
        // but allows the adjacent 01:30-02:30 window (mean 85%).
        var occupancy = new StubChargerService(chargerId,
            new OccupiedInterval(chargerId, Tomorrow.UtcDateTime.AddMinutes(15), Tomorrow.UtcDateTime.AddMinutes(90)));
        var service = new ChargingWindowService(new SampleForecastClient(clock.UtcNow, slots), clock, occupancy);

        var result = (await service.GetOptimalAsync(1, chargerId, false, default)).Data!;

        Assert.Equal("found", result.Status);
        Assert.Equal(chargerId, result.ChargerId);
        Assert.Equal("Demo Charger", result.ChargerName);
        Assert.Equal(Tomorrow.UtcDateTime.AddMinutes(90), result.StartAt);
        Assert.Equal(Tomorrow.UtcDateTime.AddMinutes(150), result.EndAt);
        Assert.Equal(85m, result.CleanEnergyPercentage);
    }

    [Fact]
    public async Task Charger_filter_returns_no_available_window_when_all_continuous_slots_are_booked()
    {
        var chargerId = Guid.NewGuid();
        var clock = new ForecastClock(Tomorrow.AddHours(-12));
        var slots = new[] { Slot(Tomorrow, 90), Slot(Tomorrow.AddMinutes(30), 90) };
        var occupancy = new StubChargerService(chargerId,
            new OccupiedInterval(chargerId, Tomorrow.UtcDateTime, Tomorrow.UtcDateTime.AddHours(1)));
        var service = new ChargingWindowService(new SampleForecastClient(clock.UtcNow, slots), clock, occupancy);

        var result = (await service.GetOptimalAsync(1, chargerId, false, default)).Data!;

        Assert.Equal("noAvailableWindow", result.Status);
        Assert.Equal(chargerId, result.ChargerId);
        Assert.Null(result.StartAt);
        Assert.Null(result.EndAt);
        Assert.Null(result.CleanEnergyPercentage);
    }

    [Fact]
    public async Task Charger_filter_propagates_not_found_for_unknown_charger()
    {
        var clock = new ForecastClock(Tomorrow.AddHours(-12));
        var occupancy = new StubChargerService(Guid.NewGuid());
        var service = new ChargingWindowService(new SampleForecastClient(clock.UtcNow), clock, occupancy);

        var result = await service.GetOptimalAsync(1, Guid.NewGuid(), false, default);

        Assert.False(result.IsSuccess);
        Assert.Equal(ErrorType.NotFound, result.Error?.Type);
        Assert.Equal("charger_not_found", result.Error?.Code);
    }

    [Fact]
    public async Task Available_only_prefers_fastest_free_charger_and_advances_when_all_bays_are_booked()
    {
        var slower = new ChargerResponse(Guid.NewGuid(), "Birmingham Station", "Birmingham", 22);
        var faster = new ChargerResponse(Guid.NewGuid(), "London Central", "London", 150);
        var clock = new ForecastClock(Tomorrow.AddHours(-12));
        var slots = new[]
        {
            Slot(Tomorrow, 95), Slot(Tomorrow.AddMinutes(30), 95),
            Slot(Tomorrow.AddHours(1), 80), Slot(Tomorrow.AddMinutes(90), 80)
        };

        // Both free at 00:00-01:00 -> recommends the fastest charger (London Central, 150 kW).
        var bothFree = new StubChargerService([slower, faster]);
        var fastestFree = (await new ChargingWindowService(
            new SampleForecastClient(clock.UtcNow, slots), clock, bothFree)
            .GetOptimalAsync(1, null, true, default)).Data!;

        Assert.Equal("found", fastestFree.Status);
        Assert.Equal(faster.Id, fastestFree.ChargerId);
        Assert.Equal(faster.Name, fastestFree.ChargerName);
        Assert.Equal(Tomorrow.UtcDateTime, fastestFree.StartAt);
        Assert.Equal(95m, fastestFree.CleanEnergyPercentage);

        // Fastest charger booked at 00:00-01:00 -> switches to slower free charger for the cleanest 00:00-01:00 window.
        var fasterBooked = new StubChargerService(
            [slower, faster],
            new OccupiedInterval(faster.Id, Tomorrow.UtcDateTime, Tomorrow.UtcDateTime.AddHours(1)));
        var bestWithSlowerFree = (await new ChargingWindowService(
            new SampleForecastClient(clock.UtcNow, slots), clock, fasterBooked)
            .GetOptimalAsync(1, null, true, default)).Data!;

        Assert.Equal("found", bestWithSlowerFree.Status);
        Assert.Equal(slower.Id, bestWithSlowerFree.ChargerId);
        Assert.Equal(slower.Name, bestWithSlowerFree.ChargerName);
        Assert.Equal(Tomorrow.UtcDateTime, bestWithSlowerFree.StartAt);
        Assert.Equal(95m, bestWithSlowerFree.CleanEnergyPercentage);

        // Both chargers booked at 00:00-01:00 -> advances to 01:00-02:00 on the fastest free charger.
        var bothBookedFirstHour = new StubChargerService(
            [slower, faster],
            new OccupiedInterval(slower.Id, Tomorrow.UtcDateTime, Tomorrow.UtcDateTime.AddHours(1)),
            new OccupiedInterval(faster.Id, Tomorrow.UtcDateTime, Tomorrow.UtcDateTime.AddHours(1)));
        var bestNextHour = (await new ChargingWindowService(
            new SampleForecastClient(clock.UtcNow, slots), clock, bothBookedFirstHour)
            .GetOptimalAsync(1, null, true, default)).Data!;

        Assert.Equal("found", bestNextHour.Status);
        Assert.Equal(faster.Id, bestNextHour.ChargerId);
        Assert.Equal(faster.Name, bestNextHour.ChargerName);
        Assert.Equal(Tomorrow.UtcDateTime.AddHours(1), bestNextHour.StartAt);
        Assert.Equal(80m, bestNextHour.CleanEnergyPercentage);

        // Both chargers booked across the entire forecast -> noAvailableWindow.
        var allBooked = new StubChargerService(
            [slower, faster],
            new OccupiedInterval(slower.Id, Tomorrow.UtcDateTime, Tomorrow.UtcDateTime.AddHours(2)),
            new OccupiedInterval(faster.Id, Tomorrow.UtcDateTime, Tomorrow.UtcDateTime.AddHours(2)));
        var noneFree = (await new ChargingWindowService(
            new SampleForecastClient(clock.UtcNow, slots), clock, allBooked)
            .GetOptimalAsync(1, null, true, default)).Data!;

        Assert.Equal("noAvailableWindow", noneFree.Status);
        Assert.Null(noneFree.ChargerId);
        Assert.Null(noneFree.StartAt);
    }

    private sealed class StubChargerService : IChargerService
    {
        private readonly ChargerResponse[] _chargers;
        private readonly OccupiedInterval[] _intervals;

        public StubChargerService(Guid knownId, params OccupiedInterval[] intervals)
            : this([new ChargerResponse(knownId, "Demo Charger", "UK", 50)], intervals) { }

        public StubChargerService(ChargerResponse[] chargers, params OccupiedInterval[] intervals)
        {
            _chargers = chargers;
            _intervals = intervals;
        }

        public Task<ChargerResponse[]> GetAllAsync(CancellationToken ct) => Task.FromResult(_chargers);

        public Task<ServiceResult<OccupiedInterval[]>> GetOccupancyAsync(
            Guid id, DateTimeOffset from, DateTimeOffset to, CancellationToken ct) =>
            Task.FromResult(_chargers.Any(c => c.Id == id)
                ? ServiceResult<OccupiedInterval[]>.Success(_intervals.Where(i => i.ChargerId == id).ToArray())
                : ServiceResult<OccupiedInterval[]>.NotFound("charger_not_found", "Charger not found."));

        public Task<OccupiedInterval[]> GetAllOccupancyAsync(
            DateTimeOffset from, DateTimeOffset to, CancellationToken ct) =>
            Task.FromResult(_intervals);
    }
}
