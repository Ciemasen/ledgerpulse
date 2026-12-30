using LedgerPulse.Application.Abstractions;

namespace LedgerPulse.Infrastructure.Tenancy;

public sealed class TenantContext : ITenantContext
{
    public Guid TenantId { get; private set; }
    public string? ActorEmail { get; private set; }
    public string? ActorRole { get; private set; }
    public string CorrelationId { get; private set; } = Guid.NewGuid().ToString("N")[..12];

    public void SetContext(Guid tenantId, string? actorEmail, string? actorRole, string correlationId)
    {
        TenantId = tenantId;
        ActorEmail = actorEmail;
        ActorRole = actorRole;
        CorrelationId = string.IsNullOrWhiteSpace(correlationId)
            ? Guid.NewGuid().ToString("N")[..12]
            : correlationId;
    }
}
