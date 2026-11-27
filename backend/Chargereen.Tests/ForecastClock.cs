using Microsoft.Extensions.Internal;

namespace Chargereen.Tests;

internal sealed class ForecastClock(DateTimeOffset now) : TimeProvider, ISystemClock
{
    public DateTimeOffset UtcNow { get; private set; } = now;
    public override DateTimeOffset GetUtcNow() => UtcNow;
    public void Advance(TimeSpan duration) => UtcNow += duration;
    public void Set(DateTimeOffset now) => UtcNow = now;
}
