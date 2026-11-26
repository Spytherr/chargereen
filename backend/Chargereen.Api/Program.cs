using Chargereen.Api.Clients;
using Chargereen.Api.Data;
using Chargereen.Api.Endpoints;
using Chargereen.Api.Middleware;
using Chargereen.Api.Services;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);
var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
var carbonIntensityBaseUrl = builder.Configuration["CarbonIntensity:BaseUrl"];
if (!Uri.TryCreate(carbonIntensityBaseUrl, UriKind.Absolute, out var carbonIntensityBaseUri)
    || carbonIntensityBaseUri.Scheme is not ("http" or "https"))
{
    throw new InvalidOperationException("CarbonIntensity:BaseUrl must be an absolute HTTP or HTTPS URL.");
}

builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddHealthChecks();
builder.Services.AddChargereenData(builder.Configuration);
builder.Services.AddScoped<IChargerService, ChargerService>();
builder.Services.AddScoped<IEnergyMixService, EnergyMixService>();
builder.Services.AddScoped<IChargingWindowService, ChargingWindowService>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHybridCache();
builder.Services.AddHttpClient<ICarbonIntensityClient, CarbonIntensityClient>(client =>
{
    client.BaseAddress = carbonIntensityBaseUri;
    client.Timeout = TimeSpan.FromSeconds(10);
});

var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
app.MapHealthEndpoints();
app.MapChargersEndpoints();
app.MapEnergyEndpoints();
app.MapChargingEndpoints();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.Run();
