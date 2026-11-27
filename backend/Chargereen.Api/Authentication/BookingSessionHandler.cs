using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Encodings.Web;
using Chargereen.Api.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Chargereen.Api.Authentication;

internal sealed class BookingSessionHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "BookingSession";

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!AuthenticationHeaderValue.TryParse(Request.Headers.Authorization, out var header) ||
            !header.Scheme.Equals("Bearer", StringComparison.OrdinalIgnoreCase))
            return AuthenticateResult.NoResult();

        if (header.Parameter is not { Length: 64 } token || !token.All(Uri.IsHexDigit))
            return AuthenticateResult.Fail("Invalid booking token.");

        var sessions = Context.RequestServices.GetRequiredService<ISessionService>();
        var id = await sessions.FindSessionAsync(token, Context.RequestAborted);
        if (id is null) return AuthenticateResult.Fail("Unknown booking session.");

        var identity = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, id.Value.ToString())], SchemeName);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName));
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.Headers.WWWAuthenticate = "Bearer";
        return base.HandleChallengeAsync(properties);
    }
}
