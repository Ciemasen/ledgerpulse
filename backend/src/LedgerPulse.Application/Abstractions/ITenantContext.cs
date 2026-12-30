namespace LedgerPulse.Application.Abstractions;

public interface ITenantContext
{
    Guid TenantId { get; }
    string? ActorEmail { get; }
    string? ActorRole { get; }
    string CorrelationId { get; }
    void SetContext(Guid tenantId, string? actorEmail, string? actorRole, string correlationId);
}
