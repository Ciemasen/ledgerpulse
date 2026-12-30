using LedgerPulse.Application.Abstractions;

namespace LedgerPulse.Infrastructure.Time;

public sealed class SystemClock : IClock
{
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;
}
