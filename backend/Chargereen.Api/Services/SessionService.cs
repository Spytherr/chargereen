using System.Security.Cryptography;
using System.Text;
using Chargereen.Api.Data;
using Chargereen.Api.Dtos.Sessions;
using Chargereen.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Chargereen.Api.Services;

internal sealed class SessionService(ChargereenContext context, TimeProvider clock) : ISessionService
{
    public async Task<SessionResponse> CreateAsync(CancellationToken ct)
    {
        var token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        context.BookingSessions.Add(new BookingSession { TokenHash = Hash(token), CreatedAt = clock.GetUtcNow() });
        await context.SaveChangesAsync(ct);
        return new SessionResponse(token);
    }

    public Task<Guid?> FindSessionAsync(string token, CancellationToken ct)
    {
        var hash = Hash(token);
        return context.BookingSessions.AsNoTracking().Where(s => s.TokenHash == hash)
            .Select(s => (Guid?)s.Id).SingleOrDefaultAsync(ct);
    }

    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.ASCII.GetBytes(token)));
}
