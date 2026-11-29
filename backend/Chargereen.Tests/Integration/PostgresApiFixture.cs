using System.Globalization;
using Chargereen.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Testcontainers.PostgreSql;
using Xunit;

namespace Chargereen.Tests.Integration;

public sealed class PostgresApiFixture : IAsyncLifetime
{
    public static readonly DateTimeOffset DefaultNow = new(2026, 11, 26, 10, 0, 0, TimeSpan.Zero);

    private readonly PostgreSqlContainer postgres = new PostgreSqlBuilder("postgres:17-alpine").Build();
    private WebApplicationFactory<Program>? factory;

    internal ForecastClock Clock { get; } = new(DefaultNow);

    public async Task InitializeAsync()
    {
        await postgres.StartAsync();
        factory = CreateFactory(writePermitLimit: 1000);
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ChargereenContext>();
        await context.Database.MigrateAsync();
    }

    public async Task DisposeAsync()
    {
        if (factory is not null) await factory.DisposeAsync();
        await postgres.DisposeAsync();
    }

    public HttpClient CreateClient() => Factory.CreateClient();

    public IServiceScope CreateScope() => Factory.Services.CreateScope();

    public WebApplicationFactory<Program> WithWritePermitLimit(int limit) => CreateFactory(limit);

    public WebApplicationFactory<Program> WithServices(Action<IServiceCollection> configure) =>
        Factory.WithWebHostBuilder(builder => builder.ConfigureServices(configure));

    public async Task ResetAsync(DateTimeOffset? now = null)
    {
        Clock.Set(now ?? DefaultNow);
        using var scope = CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ChargereenContext>();
        await context.Database.ExecuteSqlRawAsync("TRUNCATE TABLE reservations, booking_sessions;");
    }

    private WebApplicationFactory<Program> Factory =>
        factory ?? throw new InvalidOperationException("The PostgreSQL test fixture has not been initialized.");

    private WebApplicationFactory<Program> CreateFactory(int writePermitLimit) =>
        new IsolatedPostgresFactory(postgres.GetConnectionString(), Clock, writePermitLimit);

    private sealed class IsolatedPostgresFactory(string connectionString, ForecastClock clock, int writePermitLimit)
        : WebApplicationFactory<Program>
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Chargereen"] = connectionString,
                ["RateLimiting:WritePermitLimit"] = writePermitLimit.ToString(CultureInfo.InvariantCulture)
            }));
            builder.ConfigureServices(services => services.AddSingleton<TimeProvider>(clock));
        }
    }
}
