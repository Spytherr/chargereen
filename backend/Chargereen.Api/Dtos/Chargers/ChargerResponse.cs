namespace Chargereen.Api.Dtos.Chargers;

internal sealed record ChargerResponse(Guid Id, string Name, string Location, int PowerKw);
