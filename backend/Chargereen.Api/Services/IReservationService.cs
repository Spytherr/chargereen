using Chargereen.Api.Common;
using Chargereen.Api.Dtos.Reservations;

namespace Chargereen.Api.Services;

internal interface IReservationService
{
    Task<ServiceResult<ReservationResponse>> CreateAsync(Guid sessionId, CreateReservationRequest request, CancellationToken ct);
    Task<ReservationResponse[]> GetAllAsync(Guid sessionId, CancellationToken ct);
    Task<ServiceResult<ReservationResponse>> GetAsync(Guid sessionId, Guid id, CancellationToken ct);
    Task<ServiceResult> CancelAsync(Guid sessionId, Guid id, CancellationToken ct);
    Task<ServiceResult> DeleteFinishedAsync(Guid sessionId, Guid id, CancellationToken ct);
}
