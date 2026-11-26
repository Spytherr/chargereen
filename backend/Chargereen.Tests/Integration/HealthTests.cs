using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Xunit;

namespace Chargereen.Tests.Integration;

public class HealthTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task Healthy_api_returns_the_browser_contract()
    {
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("healthy", body.GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("http://localhost:5173", true)]
    [InlineData("http://127.0.0.1:5173", true)]
    [InlineData("http://localhost:5174", false)]
    public async Task Only_the_configured_frontend_origin_can_read_health(string origin, bool allowed)
    {
        using var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("Origin", origin);
        using var response = await client.GetAsync("/health");
        var hasOrigin = response.Headers.TryGetValues("Access-Control-Allow-Origin", out var origins);
        Assert.Equal(allowed, hasOrigin);
        if (allowed) Assert.Equal(origin, Assert.Single(origins!));
    }

    [Fact]
    public async Task Failed_health_check_returns_a_safe_problem()
    {
        using var unhealthy = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddHealthChecks().AddCheck("test", () => HealthCheckResult.Unhealthy("internal cause"))));
        using var client = unhealthy.CreateClient();
        using var response = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("api_unavailable", problem.GetProperty("code").GetString());
        Assert.DoesNotContain("internal cause", problem.ToString());
    }

    [Fact]
    public async Task Unexpected_exception_returns_generic_server_error()
    {
        using var broken = factory.WithWebHostBuilder(builder => builder.ConfigureServices(services =>
            services.AddSingleton<HealthCheckService, ThrowingHealthCheckService>()));
        using var client = broken.CreateClient();
        using var response = await client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("internal_error", problem.GetProperty("code").GetString());
        Assert.DoesNotContain("test exception detail", problem.ToString());
    }

    private sealed class ThrowingHealthCheckService : HealthCheckService
    {
        public override Task<HealthReport> CheckHealthAsync(
            Func<HealthCheckRegistration, bool>? predicate, CancellationToken cancellationToken = default)
            => throw new InvalidOperationException("test exception detail");
    }

    [Fact]
    public async Task Missing_route_returns_problem_details()
    {
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/missing");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.Equal(404, problem?.Status);
    }

    [Fact]
    public async Task Development_openapi_describes_health()
    {
        using var client = factory.CreateClient();
        var document = await client.GetFromJsonAsync<JsonElement>("/openapi/v1.json");
        var operation = document.GetProperty("paths").GetProperty("/health").GetProperty("get");
        Assert.Equal("GetHealth", operation.GetProperty("operationId").GetString());
    }
}
