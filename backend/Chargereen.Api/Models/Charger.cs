namespace Chargereen.Api.Models;

internal sealed class Charger
{
    public Guid Id { get; init; }
    public required string Name { get; init; }
    public required string Location { get; init; }
    public int PowerKw { get; init; }
}
