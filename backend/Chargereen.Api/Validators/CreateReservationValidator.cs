using Chargereen.Api.Dtos.Reservations;
using FluentValidation;

namespace Chargereen.Api.Validators;

internal sealed class CreateReservationValidator : AbstractValidator<CreateReservationRequest>
{
    public CreateReservationValidator()
    {
        RuleFor(r => r.ChargerId).NotEmpty().OverridePropertyName("chargerId");
        RuleFor(r => r.StartAt).Must((request, _) => request.StartUtc.HasValue)
            .WithMessage("Use an ISO 8601 timestamp with Z or an explicit offset.").OverridePropertyName("startAt");
        RuleFor(r => r.DurationHours).Must(h => h is >= 1 and <= 6 && h == decimal.Truncate(h))
            .WithMessage("Enter a whole number of hours from 1 to 6.").OverridePropertyName("durationHours");
    }
}
