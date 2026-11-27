using Chargereen.Api.Dtos.Sessions;

namespace Chargereen.Api.Services;

internal interface ISessionService
{
    Task<SessionResponse> CreateAsync(CancellationToken ct);
    Task<Guid?> FindSessionAsync(string token, CancellationToken ct);
}
