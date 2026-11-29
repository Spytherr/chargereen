using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Chargereen.Api.Clients;
using Chargereen.Api.Common;
using Chargereen.Api.Data;
using Chargereen.Api.Dtos.Reservations;
using Chargereen.Api.Models;
using Chargereen.Api.Services;
using Chargereen.Tests.Unit;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

namespace Chargereen.Tests.Integration;

public class ReservationsEndpointsTests(PostgresApiFixture fixture)
    : IClassFixture<PostgresApiFixture>, IAsyncLifetime
{
    private static readonly Guid LondonId = Guid.Parse("00000000-0000-4000-8000-000000000001");
    private static readonly Guid ManchesterId = Guid.Parse("00000000-0000-4000-8000-000000000002");
    private static readonly Guid BirminghamId = Guid.Parse("00000000-0000-4000-8000-000000000003");
    private static readonly DateTimeOffset BaseStart = PostgresApiFixture.DefaultNow.AddHours(2);

    public Task InitializeAsync() => fixture.ResetAsync();

    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task Chargers_endpoint_returns_the_three_seeded_chargers()
    {
        using var client = fixture.CreateClient();
        var chargers = await client.GetFromJsonAsync<JsonElement[]>("/api/chargers");

        Assert.NotNull(chargers);
        Assert.Equal(3, chargers.Length);
        Assert.Equal(
            new (Guid, string?, string?, int)[]
            {
                (BirminghamId, "Birmingham Station", "Birmingham", 22),
                (LondonId, "London Central", "London", 150),
                (ManchesterId, "Manchester Hub", "Manchester", 50)
            },
            chargers.Select(c => (
                c.GetProperty("id").GetGuid(),
                c.GetProperty("name").GetString(),
                c.GetProperty("location").GetString(),
                c.GetProperty("powerKw").GetInt32())));
    }

    [Fact]
    public async Task Session_creation_sets_no_store_and_private_routes_require_a_valid_bearer_token()
    {
        using var client = fixture.CreateClient();
        using var sessionResponse = await client.PostAsync("/api/sessions", null);

        Assert.Equal(HttpStatusCode.Created, sessionResponse.StatusCode);
        Assert.True(sessionResponse.Headers.CacheControl?.NoStore);
        var session = await sessionResponse.Content.ReadFromJsonAsync<JsonElement>();
        var token = session.GetProperty("token").GetString();
        Assert.NotNull(token);
        Assert.Equal(64, token.Length);
        Assert.All(token, ch => Assert.True(Uri.IsHexDigit(ch)));

        var unknownToken = new string('A', 64);
        var authValues = new[] { null, "Bearer short", $"Bearer {unknownToken}", "Basic dXNlcjpwYXNz" };
        var id = Guid.NewGuid();
        foreach (var auth in authValues)
        {
            foreach (var request in new[]
            {
                new HttpRequestMessage(HttpMethod.Get, "/api/reservations"),
                new HttpRequestMessage(HttpMethod.Get, $"/api/reservations/{id}"),
                new HttpRequestMessage(HttpMethod.Delete, $"/api/reservations/{id}"),
                new HttpRequestMessage(HttpMethod.Post, "/api/reservations")
                {
                    Content = JsonContent.Create(new { chargerId = LondonId, startAt = FormatIso(BaseStart), durationHours = 2 })
                }
            })
            {
                if (auth is not null) request.Headers.TryAddWithoutValidation("Authorization", auth);
                using var response = await client.SendAsync(request);
                Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
                Assert.Contains("Bearer", response.Headers.WwwAuthenticate.Select(h => h.Scheme));
            }
        }
    }

    [Fact]
    public async Task Creates_a_reservation_returns_location_and_persists_across_contexts()
    {
        using var client = await CreateAuthenticatedClientAsync();

        using var created = await PostReservationAsync(client, LondonId, BaseStart, 3);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        Assert.NotNull(created.Headers.Location);

        var body = await created.Content.ReadFromJsonAsync<JsonElement>();
        var id = body.GetProperty("id").GetGuid();
        Assert.Equal($"/api/reservations/{id}", created.Headers.Location.AbsolutePath);
        Assert.Equal(LondonId, body.GetProperty("chargerId").GetGuid());
        Assert.Equal("London Central", body.GetProperty("chargerName").GetString());
        Assert.Equal("2026-11-26T12:00:00Z", body.GetProperty("startAt").GetString());
        Assert.Equal("2026-11-26T15:00:00Z", body.GetProperty("endAt").GetString());
        Assert.Equal(3, body.GetProperty("durationHours").GetInt32());
        Assert.Equal("upcoming", body.GetProperty("status").GetString());

        using var fetched = await client.GetAsync(created.Headers.Location);
        Assert.Equal(HttpStatusCode.OK, fetched.StatusCode);
        var fetchedBody = await fetched.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(id, fetchedBody.GetProperty("id").GetGuid());
        Assert.Equal("London Central", fetchedBody.GetProperty("chargerName").GetString());

        var list = await client.GetFromJsonAsync<JsonElement[]>("/api/reservations");
        Assert.NotNull(list);
        Assert.Equal(id, Assert.Single(list).GetProperty("id").GetGuid());

        using var freshScope = fixture.CreateScope();
        var freshContext = freshScope.ServiceProvider.GetRequiredService<ChargereenContext>();
        var persisted = await freshContext.Reservations.AsNoTracking().SingleOrDefaultAsync(r => r.Id == id);
        Assert.NotNull(persisted);
        Assert.Equal(LondonId, persisted.ChargerId);
        Assert.Equal(BaseStart, persisted.StartAt);
        Assert.Equal(BaseStart.AddHours(3), persisted.EndAt);
        Assert.Null(persisted.CancelledAt);
    }

    [Fact]
    public async Task Allows_starting_at_now_even_with_sub_microsecond_clock_ticks()
    {
        var nowWithSubMicrosecondTicks = PostgresApiFixture.DefaultNow.AddTicks(7);
        fixture.Clock.Set(nowWithSubMicrosecondTicks);
        using var client = await CreateAuthenticatedClientAsync();

        using var response = await client.PostAsJsonAsync("/api/reservations", new
        {
            chargerId = LondonId,
            startAt = nowWithSubMicrosecondTicks.ToString("O"),
            durationHours = 1
        });

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Theory]
    [InlineData("00000000-0000-0000-0000-000000000000", "2026-11-26T12:00:00Z", 2, "chargerId")]
    [InlineData("00000000-0000-4000-8000-000000000001", "2026-11-26T12:00:00", 2, "startAt")]
    [InlineData("00000000-0000-4000-8000-000000000001", "not-a-timestamp", 2, "startAt")]
    [InlineData("00000000-0000-4000-8000-000000000001", "2026-11-26T12:00:00Z", 0, "durationHours")]
    [InlineData("00000000-0000-4000-8000-000000000001", "2026-11-26T12:00:00Z", 7, "durationHours")]
    [InlineData("00000000-0000-4000-8000-000000000001", "2026-11-26T12:00:00Z", 1.5, "durationHours")]
    public async Task Rejects_invalid_reservation_fields(
        string chargerId, string startAt, decimal durationHours, string expectedField)
    {
        using var client = await CreateAuthenticatedClientAsync();

        using var response = await client.PostAsJsonAsync("/api/reservations", new
        {
            chargerId = Guid.Parse(chargerId),
            startAt,
            durationHours
        });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("validation_error", problem.GetProperty("code").GetString());
        Assert.NotEmpty(problem.GetProperty("errors").GetProperty(expectedField).EnumerateArray());
    }

    [Fact]
    public async Task Rejects_start_in_the_past_and_unknown_charger()
    {
        using var client = await CreateAuthenticatedClientAsync();

        using var past = await PostReservationAsync(client, LondonId, PostgresApiFixture.DefaultNow.AddSeconds(-1), 1);
        Assert.Equal(HttpStatusCode.BadRequest, past.StatusCode);
        var pastProblem = await past.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("start_in_past", pastProblem.GetProperty("code").GetString());

        using var missingCharger = await PostReservationAsync(client, Guid.NewGuid(), BaseStart, 1);
        Assert.Equal(HttpStatusCode.NotFound, missingCharger.StatusCode);
        var missingProblem = await missingCharger.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("charger_not_found", missingProblem.GetProperty("code").GetString());
    }

    [Theory]
    [InlineData(0, 3)]  // exact match
    [InlineData(-1, 2)] // overlaps start
    [InlineData(2, 2)]  // overlaps end
    [InlineData(1, 1)]  // contained inside
    [InlineData(-1, 5)] // encloses existing
    public async Task Rejects_all_forms_of_overlap_on_the_same_charger(int startOffsetHours, int durationHours)
    {
        using var first = await CreateAuthenticatedClientAsync();
        using var second = await CreateAuthenticatedClientAsync();

        using var initial = await PostReservationAsync(first, LondonId, BaseStart, 3);
        Assert.Equal(HttpStatusCode.Created, initial.StatusCode);

        using var conflicting = await PostReservationAsync(second, LondonId, BaseStart.AddHours(startOffsetHours), durationHours);
        Assert.Equal(HttpStatusCode.Conflict, conflicting.StatusCode);
        Assert.Equal("application/problem+json", conflicting.Content.Headers.ContentType?.MediaType);
        var problem = await conflicting.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("reservation_conflict", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Allows_adjacent_boundaries_and_same_time_on_different_chargers()
    {
        using var client = await CreateAuthenticatedClientAsync();

        using var middle = await PostReservationAsync(client, LondonId, BaseStart, 2);
        using var before = await PostReservationAsync(client, LondonId, BaseStart.AddHours(-2), 2);
        using var after = await PostReservationAsync(client, LondonId, BaseStart.AddHours(2), 2);
        using var otherCharger = await PostReservationAsync(client, ManchesterId, BaseStart, 2);

        Assert.Equal(HttpStatusCode.Created, middle.StatusCode);
        Assert.Equal(HttpStatusCode.Created, before.StatusCode);
        Assert.Equal(HttpStatusCode.Created, after.StatusCode);
        Assert.Equal(HttpStatusCode.Created, otherCharger.StatusCode);
    }

    [Fact]
    public async Task Cancelling_frees_slot_is_idempotent_and_rejects_completed_reservations()
    {
        using var owner = await CreateAuthenticatedClientAsync();
        using var other = await CreateAuthenticatedClientAsync();

        using var created = await PostReservationAsync(owner, LondonId, BaseStart, 2);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        using var cancel = await owner.DeleteAsync($"/api/reservations/{id}");
        Assert.Equal(HttpStatusCode.NoContent, cancel.StatusCode);

        using var cancelAgain = await owner.DeleteAsync($"/api/reservations/{id}");
        Assert.Equal(HttpStatusCode.NoContent, cancelAgain.StatusCode);

        var cancelled = await owner.GetFromJsonAsync<JsonElement>($"/api/reservations/{id}");
        Assert.Equal("cancelled", cancelled.GetProperty("status").GetString());

        // Another user can rebook the freed slot immediately.
        using var rebooked = await PostReservationAsync(other, LondonId, BaseStart, 2);
        Assert.Equal(HttpStatusCode.Created, rebooked.StatusCode);
        var rebookedId = (await rebooked.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        // An in-progress reservation can still be cancelled.
        fixture.Clock.Set(BaseStart.AddMinutes(30));
        var inProgress = await other.GetFromJsonAsync<JsonElement>($"/api/reservations/{rebookedId}");
        Assert.Equal("inProgress", inProgress.GetProperty("status").GetString());
        using var cancelInProgress = await other.DeleteAsync($"/api/reservations/{rebookedId}");
        Assert.Equal(HttpStatusCode.NoContent, cancelInProgress.StatusCode);

        // A completed reservation cannot be cancelled.
        using var upcoming = await PostReservationAsync(owner, ManchesterId, BaseStart.AddHours(1), 1);
        Assert.Equal(HttpStatusCode.Created, upcoming.StatusCode);
        var completedId = (await upcoming.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        fixture.Clock.Set(BaseStart.AddHours(2));
        var completed = await owner.GetFromJsonAsync<JsonElement>($"/api/reservations/{completedId}");
        Assert.Equal("completed", completed.GetProperty("status").GetString());

        using var cancelCompleted = await owner.DeleteAsync($"/api/reservations/{completedId}");
        Assert.Equal(HttpStatusCode.Conflict, cancelCompleted.StatusCode);
        var problem = await cancelCompleted.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("reservation_completed", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Foreign_sessions_cannot_view_or_cancel_another_sessions_reservation()
    {
        using var owner = await CreateAuthenticatedClientAsync();
        using var stranger = await CreateAuthenticatedClientAsync();

        using var created = await PostReservationAsync(owner, LondonId, BaseStart, 2);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        var strangerList = await stranger.GetFromJsonAsync<JsonElement[]>("/api/reservations");
        Assert.NotNull(strangerList);
        Assert.Empty(strangerList);

        using var getForeign = await stranger.GetAsync($"/api/reservations/{id}");
        Assert.Equal(HttpStatusCode.NotFound, getForeign.StatusCode);
        Assert.Equal("reservation_not_found", (await getForeign.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());

        using var deleteForeign = await stranger.DeleteAsync($"/api/reservations/{id}");
        Assert.Equal(HttpStatusCode.NotFound, deleteForeign.StatusCode);
        Assert.Equal("reservation_not_found", (await deleteForeign.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());

        // Owner's reservation remains active.
        var stillActive = await owner.GetFromJsonAsync<JsonElement>($"/api/reservations/{id}");
        Assert.Equal("upcoming", stillActive.GetProperty("status").GetString());
    }

    [Fact]
    public async Task Public_occupancy_returns_only_active_intersecting_intervals_without_owner_data()
    {
        using var owner = await CreateAuthenticatedClientAsync();
        using var anonymous = fixture.CreateClient();

        // Query window: [BaseStart + 2h, BaseStart + 8h)
        var rangeFrom = BaseStart.AddHours(2);
        var rangeTo = BaseStart.AddHours(8);

        // Included: starts before `from` and overlaps into the window [BaseStart + 1h, BaseStart + 3h)
        using (var r1 = await PostReservationAsync(owner, LondonId, BaseStart.AddHours(1), 2))
            Assert.Equal(HttpStatusCode.Created, r1.StatusCode);
        // Included: inside window [BaseStart + 4h, BaseStart + 6h)
        using (var r2 = await PostReservationAsync(owner, LondonId, BaseStart.AddHours(4), 2))
            Assert.Equal(HttpStatusCode.Created, r2.StatusCode);
        // Excluded: ends exactly at `from` [BaseStart, BaseStart + 1h) and starts at `to` [BaseStart + 8h, BaseStart + 9h)
        using (var r3 = await PostReservationAsync(owner, LondonId, BaseStart, 1))
            Assert.Equal(HttpStatusCode.Created, r3.StatusCode);
        using (var r4 = await PostReservationAsync(owner, LondonId, BaseStart.AddHours(8), 1))
            Assert.Equal(HttpStatusCode.Created, r4.StatusCode);
        // Excluded: cancelled reservation inside window [BaseStart + 6h, BaseStart + 7h)
        using var toCancel = await PostReservationAsync(owner, LondonId, BaseStart.AddHours(6), 1);
        var cancelId = (await toCancel.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        using (var cancelled = await owner.DeleteAsync($"/api/reservations/{cancelId}"))
            Assert.Equal(HttpStatusCode.NoContent, cancelled.StatusCode);

        var url = $"/api/chargers/{LondonId}/reservations?from={Uri.EscapeDataString(FormatIso(rangeFrom))}&to={Uri.EscapeDataString(FormatIso(rangeTo))}";
        var occupied = await anonymous.GetFromJsonAsync<JsonElement[]>(url);

        Assert.NotNull(occupied);
        Assert.Equal(2, occupied.Length);
        Assert.Equal(FormatIso(BaseStart.AddHours(1)), occupied[0].GetProperty("startAt").GetString());
        Assert.Equal(FormatIso(BaseStart.AddHours(3)), occupied[0].GetProperty("endAt").GetString());
        Assert.Equal(FormatIso(BaseStart.AddHours(4)), occupied[1].GetProperty("startAt").GetString());
        Assert.Equal(FormatIso(BaseStart.AddHours(6)), occupied[1].GetProperty("endAt").GetString());

        foreach (var item in occupied)
        {
            var propertyNames = item.EnumerateObject().Select(p => p.Name).OrderBy(n => n).ToArray();
            Assert.Equal(new[] { "chargerId", "endAt", "startAt" }, propertyNames);
            Assert.Equal(LondonId, item.GetProperty("chargerId").GetGuid());
        }

        // Unknown charger returns 404.
        using var unknown = await anonymous.GetAsync(
            $"/api/chargers/{Guid.NewGuid()}/reservations?from={Uri.EscapeDataString(FormatIso(rangeFrom))}&to={Uri.EscapeDataString(FormatIso(rangeTo))}");
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);

        // 42 UK calendar days across autumn DST (42d + 1h) succeeds.
        using var dstMonth = await anonymous.GetAsync(
            $"/api/chargers/{LondonId}/reservations?from={Uri.EscapeDataString("2026-09-28T00:00:00+01:00")}&to={Uri.EscapeDataString("2026-11-09T00:00:00+00:00")}");
        Assert.Equal(HttpStatusCode.OK, dstMonth.StatusCode);

        // Invalid ranges return 400 invalid_range.
        foreach (var badQuery in new[]
        {
            "from=2026-11-26T12:00:00&to=2026-11-27T12:00:00Z",
            "from=2026-11-27T12:00:00Z&to=2026-11-27T12:00:00Z",
            "from=2026-11-26T00:00:00Z&to=2027-01-09T00:00:00Z"
        })
        {
            using var invalid = await anonymous.GetAsync($"/api/chargers/{LondonId}/reservations?{badQuery}");
            Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);
            var problem = await invalid.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("invalid_range", problem.GetProperty("code").GetString());
        }
    }

    [Fact]
    public async Task Concurrent_http_requests_for_the_same_slot_produce_one_created_and_one_conflict()
    {
        using var first = await CreateAuthenticatedClientAsync();
        using var second = await CreateAuthenticatedClientAsync();
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        var firstTask = Task.Run(async () =>
        {
            await gate.Task;
            return await PostReservationAsync(first, LondonId, BaseStart, 2);
        });
        var secondTask = Task.Run(async () =>
        {
            await gate.Task;
            return await PostReservationAsync(second, LondonId, BaseStart, 2);
        });

        gate.SetResult();
        var responses = await Task.WhenAll(firstTask, secondTask);
        try
        {
            Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
            var conflict = Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
            var problem = await conflict.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal("reservation_conflict", problem.GetProperty("code").GetString());
        }
        finally
        {
            foreach (var response in responses) response.Dispose();
        }

        using var verifyScope = fixture.CreateScope();
        var verifyContext = verifyScope.ServiceProvider.GetRequiredService<ChargereenContext>();
        var activeCount = await verifyContext.Reservations.AsNoTracking()
            .CountAsync(r => r.ChargerId == LondonId && r.CancelledAt == null);
        Assert.Equal(1, activeCount);
    }

    [Fact]
    public async Task Concurrent_service_calls_with_independent_scopes_allow_only_one_reservation()
    {
        Guid sessionA, sessionB;
        using (var setupScope = fixture.CreateScope())
        {
            var sessions = setupScope.ServiceProvider.GetRequiredService<ISessionService>();
            var tokenA = (await sessions.CreateAsync(default)).Token;
            var tokenB = (await sessions.CreateAsync(default)).Token;
            sessionA = (await sessions.FindSessionAsync(tokenA, default))!.Value;
            sessionB = (await sessions.FindSessionAsync(tokenB, default))!.Value;
        }

        var request = new CreateReservationRequest(LondonId, FormatIso(BaseStart), 2);
        var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

        async Task<ServiceResult<ReservationResponse>> BookInOwnScopeAsync(Guid sessionId)
        {
            using var scope = fixture.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<IReservationService>();
            await gate.Task;
            return await service.CreateAsync(sessionId, request, default);
        }

        var first = Task.Run(() => BookInOwnScopeAsync(sessionA));
        var second = Task.Run(() => BookInOwnScopeAsync(sessionB));
        gate.SetResult();

        var results = await Task.WhenAll(first, second);
        Assert.Single(results, r => r.IsSuccess);
        var failed = Assert.Single(results, r => !r.IsSuccess);
        Assert.Equal(ErrorType.Conflict, failed.Error?.Type);
        Assert.Equal("reservation_conflict", failed.Error?.Code);

        using var verifyScope = fixture.CreateScope();
        var verifyContext = verifyScope.ServiceProvider.GetRequiredService<ChargereenContext>();
        Assert.Equal(1, await verifyContext.Reservations.AsNoTracking().CountAsync(r => r.ChargerId == LondonId));
    }

    [Fact]
    public async Task Postgres_exclusion_constraint_blocks_direct_overlapping_insert()
    {
        using var scope = fixture.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ChargereenContext>();
        var session = new BookingSession { TokenHash = new string('B', 64), CreatedAt = PostgresApiFixture.DefaultNow };
        context.BookingSessions.Add(session);
        await context.SaveChangesAsync();

        context.Reservations.Add(new Reservation
        {
            ChargerId = LondonId, SessionId = session.Id,
            StartAt = BaseStart, EndAt = BaseStart.AddHours(2), CreatedAt = PostgresApiFixture.DefaultNow
        });
        await context.SaveChangesAsync();

        context.Reservations.Add(new Reservation
        {
            ChargerId = LondonId, SessionId = session.Id,
            StartAt = BaseStart.AddHours(1), EndAt = BaseStart.AddHours(3), CreatedAt = PostgresApiFixture.DefaultNow
        });
        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => context.SaveChangesAsync());
        var pg = Assert.IsType<PostgresException>(ex.InnerException);
        Assert.Equal(PostgresErrorCodes.ExclusionViolation, pg.SqlState);
        Assert.Equal("no_overlapping_reservations", pg.ConstraintName);
    }

    [Fact]
    public async Task Write_rate_limiter_rejects_requests_above_the_configured_limit()
    {
        using var limitedApp = fixture.WithWritePermitLimit(2);
        using var client = limitedApp.CreateClient();

        using var first = await client.PostAsync("/api/sessions", null);
        using var second = await client.PostAsync("/api/sessions", null);
        using var third = await client.PostAsync("/api/sessions", null);

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Created, second.StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, third.StatusCode);
        Assert.Equal("application/problem+json", third.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Optimal_charging_with_charger_filter_respects_active_bookings_and_releases_cancelled_slots()
    {
        var tomorrowNoon = new DateTimeOffset(2026, 11, 27, 12, 0, 0, TimeSpan.Zero);
        var forecastClient = new SampleForecastClient(
            PostgresApiFixture.DefaultNow,
            SampleForecastClient.Slot(tomorrowNoon, 95),
            SampleForecastClient.Slot(tomorrowNoon.AddMinutes(30), 95),
            SampleForecastClient.Slot(tomorrowNoon.AddHours(1), 80),
            SampleForecastClient.Slot(tomorrowNoon.AddMinutes(90), 80));

        using var app = fixture.WithServices(services =>
            services.AddSingleton<ICarbonIntensityClient>(forecastClient));
        using var client = app.CreateClient();

        using var sessionRes = await client.PostAsync("/api/sessions", null);
        var token = (await sessionRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        using var booked = await PostReservationAsync(client, LondonId, tomorrowNoon, 1);
        Assert.Equal(HttpStatusCode.Created, booked.StatusCode);
        var bookingId = (await booked.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        // Grid-only recommendation remains unaffected by charger reservations.
        var gridOnly = await client.GetFromJsonAsync<JsonElement>("/api/charging/optimal?hours=1");
        Assert.Equal("2026-11-27T12:00:00Z", gridOnly.GetProperty("startAt").GetString());
        Assert.Equal(95m, gridOnly.GetProperty("cleanEnergyPercentage").GetDecimal());

        // London Central skips the booked 12:00-13:00 hour and picks the adjacent 13:00-14:00 hour.
        var londonBest = await client.GetFromJsonAsync<JsonElement>($"/api/charging/optimal?hours=1&chargerId={LondonId}");
        Assert.Equal("found", londonBest.GetProperty("status").GetString());
        Assert.Equal(LondonId, londonBest.GetProperty("chargerId").GetGuid());
        Assert.Equal("2026-11-27T13:00:00Z", londonBest.GetProperty("startAt").GetString());
        Assert.Equal(80m, londonBest.GetProperty("cleanEnergyPercentage").GetDecimal());

        // Manchester Hub is still free at 12:00-13:00.
        var manchesterBest = await client.GetFromJsonAsync<JsonElement>($"/api/charging/optimal?hours=1&chargerId={ManchesterId}");
        Assert.Equal("2026-11-27T12:00:00Z", manchesterBest.GetProperty("startAt").GetString());
        Assert.Equal(95m, manchesterBest.GetProperty("cleanEnergyPercentage").GetDecimal());

        // Cancelling London's booking restores 12:00-13:00 as the cleanest available window.
        using var cancel = await client.DeleteAsync($"/api/reservations/{bookingId}");
        Assert.Equal(HttpStatusCode.NoContent, cancel.StatusCode);
        var londonAfterCancel = await client.GetFromJsonAsync<JsonElement>($"/api/charging/optimal?hours=1&chargerId={LondonId}");
        Assert.Equal("2026-11-27T12:00:00Z", londonAfterCancel.GetProperty("startAt").GetString());
        Assert.Equal(95m, londonAfterCancel.GetProperty("cleanEnergyPercentage").GetDecimal());

        // Unknown charger returns 404.
        using var unknown = await client.GetAsync($"/api/charging/optimal?hours=1&chargerId={Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }

    [Fact]
    public async Task Optimal_charging_with_available_only_switches_free_charger_and_advances_when_all_bays_booked()
    {
        var tomorrowNoon = new DateTimeOffset(2026, 11, 27, 12, 0, 0, TimeSpan.Zero);
        var forecastClient = new SampleForecastClient(
            PostgresApiFixture.DefaultNow,
            SampleForecastClient.Slot(tomorrowNoon, 95),
            SampleForecastClient.Slot(tomorrowNoon.AddMinutes(30), 95),
            SampleForecastClient.Slot(tomorrowNoon.AddHours(1), 80),
            SampleForecastClient.Slot(tomorrowNoon.AddMinutes(90), 80));

        using var app = fixture.WithServices(services =>
            services.AddSingleton<ICarbonIntensityClient>(forecastClient));
        using var client = app.CreateClient();

        using var sessionRes = await client.PostAsync("/api/sessions", null);
        var token = (await sessionRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("token").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        // Book London Central (fastest, 150 kW) at 12:00-13:00 -> availableOnly=true recommends Manchester Hub (50 kW).
        using var bookLondon = await PostReservationAsync(client, LondonId, tomorrowNoon, 1);
        Assert.Equal(HttpStatusCode.Created, bookLondon.StatusCode);

        var anyAfterLondon = await client.GetFromJsonAsync<JsonElement>("/api/charging/optimal?hours=1&availableOnly=true");
        Assert.Equal("found", anyAfterLondon.GetProperty("status").GetString());
        Assert.Equal("2026-11-27T12:00:00Z", anyAfterLondon.GetProperty("startAt").GetString());
        Assert.Equal(ManchesterId, anyAfterLondon.GetProperty("chargerId").GetGuid());
        Assert.Equal("Manchester Hub", anyAfterLondon.GetProperty("chargerName").GetString());

        // Book Manchester Hub and Birmingham Station at 12:00-13:00 too -> all bays occupied at 12:00, so advances to 13:00 (London Central).
        using var bookManchester = await PostReservationAsync(client, ManchesterId, tomorrowNoon, 1);
        using var bookBirmingham = await PostReservationAsync(client, BirminghamId, tomorrowNoon, 1);
        Assert.Equal(HttpStatusCode.Created, bookManchester.StatusCode);
        Assert.Equal(HttpStatusCode.Created, bookBirmingham.StatusCode);

        var anyAfterAllThree = await client.GetFromJsonAsync<JsonElement>("/api/charging/optimal?hours=1&availableOnly=true");
        Assert.Equal("found", anyAfterAllThree.GetProperty("status").GetString());
        Assert.Equal("2026-11-27T13:00:00Z", anyAfterAllThree.GetProperty("startAt").GetString());
        Assert.Equal(LondonId, anyAfterAllThree.GetProperty("chargerId").GetGuid());
        Assert.Equal("London Central", anyAfterAllThree.GetProperty("chargerName").GetString());
        Assert.Equal(80m, anyAfterAllThree.GetProperty("cleanEnergyPercentage").GetDecimal());
    }

    [Fact]
    public async Task Permanent_delete_removes_cancelled_and_completed_reservations_and_rejects_active_or_foreign()
    {
        using var owner = await CreateAuthenticatedClientAsync();
        using var stranger = await CreateAuthenticatedClientAsync();
        using var anonymous = fixture.CreateClient();

        using var firstRes = await PostReservationAsync(owner, LondonId, BaseStart, 2);
        Assert.Equal(HttpStatusCode.Created, firstRes.StatusCode);
        var firstId = (await firstRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        // Invalid permanent query value returns 400.
        using var invalidMode = await owner.DeleteAsync($"/api/reservations/{firstId}?permanent=maybe");
        Assert.Equal(HttpStatusCode.BadRequest, invalidMode.StatusCode);
        var invalidProblem = await invalidMode.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("invalid_delete_mode", invalidProblem.GetProperty("code").GetString());

        // Active (upcoming) reservation cannot be permanently deleted.
        using var deleteUpcoming = await owner.DeleteAsync($"/api/reservations/{firstId}?permanent=true");
        Assert.Equal(HttpStatusCode.Conflict, deleteUpcoming.StatusCode);
        Assert.Equal("reservation_active",
            (await deleteUpcoming.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());

        // Active (inProgress) reservation cannot be permanently deleted either.
        fixture.Clock.Set(BaseStart.AddMinutes(30));
        using var deleteInProgress = await owner.DeleteAsync($"/api/reservations/{firstId}?permanent=true");
        Assert.Equal(HttpStatusCode.Conflict, deleteInProgress.StatusCode);
        Assert.Equal("reservation_active",
            (await deleteInProgress.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());

        // Cancel first reservation, verify foreign session cannot permanently delete it, then owner deletes it.
        using var cancelFirst = await owner.DeleteAsync($"/api/reservations/{firstId}");
        Assert.Equal(HttpStatusCode.NoContent, cancelFirst.StatusCode);

        using var foreignDelete = await stranger.DeleteAsync($"/api/reservations/{firstId}?permanent=true");
        Assert.Equal(HttpStatusCode.NotFound, foreignDelete.StatusCode);

        using var deleteCancelled = await owner.DeleteAsync($"/api/reservations/{firstId}?permanent=true");
        Assert.Equal(HttpStatusCode.NoContent, deleteCancelled.StatusCode);

        using var fetchDeleted = await owner.GetAsync($"/api/reservations/{firstId}");
        Assert.Equal(HttpStatusCode.NotFound, fetchDeleted.StatusCode);

        // Create a second reservation, advance clock past completion, verify permanent delete removes it from list and calendar occupancy.
        using var secondRes = await PostReservationAsync(owner, ManchesterId, BaseStart.AddHours(1), 1);
        Assert.Equal(HttpStatusCode.Created, secondRes.StatusCode);
        var secondId = (await secondRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        fixture.Clock.Set(BaseStart.AddHours(3));
        using var deleteCompleted = await owner.DeleteAsync($"/api/reservations/{secondId}?permanent=true");
        Assert.Equal(HttpStatusCode.NoContent, deleteCompleted.StatusCode);

        var remaining = await owner.GetFromJsonAsync<JsonElement[]>("/api/reservations");
        Assert.NotNull(remaining);
        Assert.Empty(remaining);

        var occupancyUrl = $"/api/chargers/{ManchesterId}/reservations?from={Uri.EscapeDataString(FormatIso(BaseStart))}&to={Uri.EscapeDataString(FormatIso(BaseStart.AddHours(4)))}";
        var occupancy = await anonymous.GetFromJsonAsync<JsonElement[]>(occupancyUrl);
        Assert.NotNull(occupancy);
        Assert.Empty(occupancy);
    }

    private async Task<HttpClient> CreateAuthenticatedClientAsync()
    {
        var client = fixture.CreateClient();
        using var response = await client.PostAsync("/api/sessions", null);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var session = await response.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", session.GetProperty("token").GetString()!);
        return client;
    }

    private static Task<HttpResponseMessage> PostReservationAsync(
        HttpClient client, Guid chargerId, DateTimeOffset startAt, int durationHours) =>
        client.PostAsJsonAsync("/api/reservations", new
        {
            chargerId,
            startAt = FormatIso(startAt),
            durationHours
        });

    private static string FormatIso(DateTimeOffset value) =>
        value.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);
}
