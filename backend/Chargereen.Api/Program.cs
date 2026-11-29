using System.Threading.RateLimiting;
using Chargereen.Api.Authentication;
using Chargereen.Api.Clients;
using Chargereen.Api.Data;
using Chargereen.Api.Endpoints;
using Chargereen.Api.Dtos.Reservations;
using Chargereen.Api.Middleware;
using Chargereen.Api.Services;
using Chargereen.Api.Validators;
using FluentValidation;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);
var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
var carbonIntensityBaseUrl = builder.Configuration["CarbonIntensity:BaseUrl"];
if (!Uri.TryCreate(carbonIntensityBaseUrl, UriKind.Absolute, out var carbonIntensityBaseUri)
    || carbonIntensityBaseUri.Scheme is not ("http" or "https"))
{
    throw new InvalidOperationException("CarbonIntensity:BaseUrl must be an absolute HTTP or HTTPS URL.");
}

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddHealthChecks();
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = false);
builder.Services.AddAuthentication(BookingSessionHandler.SchemeName)
    .AddScheme<AuthenticationSchemeOptions, BookingSessionHandler>(BookingSessionHandler.SchemeName, _ => { });
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests);
builder.Services.AddOptions<RateLimiterOptions>().Configure<IConfiguration>((options, config) =>
{
    var writePermitLimit = config.GetValue("RateLimiting:WritePermitLimit", 30);
    if (writePermitLimit <= 0)
    {
        throw new InvalidOperationException("RateLimiting:WritePermitLimit must be greater than zero.");
    }

    options.AddPolicy("write", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "local", _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = writePermitLimit, Window = TimeSpan.FromMinutes(1)
        }));
});
builder.Services.AddChargereenData(builder.Configuration);
builder.Services.AddScoped<ISessionService, SessionService>();
builder.Services.AddScoped<IReservationService, ReservationService>();
builder.Services.AddScoped<IValidator<CreateReservationRequest>, CreateReservationValidator>();
builder.Services.AddScoped<IChargerService, ChargerService>();
builder.Services.AddScoped<IEnergyMixService, EnergyMixService>();
builder.Services.AddScoped<IChargingWindowService, ChargingWindowService>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<StaleForecastStore>();
builder.Services.AddHybridCache();
builder.Services.AddHttpClient<ICarbonIntensityClient, CarbonIntensityClient>(client =>
{
    client.BaseAddress = carbonIntensityBaseUri;
    client.Timeout = TimeSpan.FromSeconds(10);
});

var app = builder.Build();
app.UseForwardedHeaders();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapHealthEndpoints();
app.MapChargersEndpoints();
app.MapSessionsEndpoints();
app.MapReservationsEndpoints();
app.MapEnergyEndpoints();
app.MapChargingEndpoints();

if (app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("OpenApi:Enabled"))
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.Run();
