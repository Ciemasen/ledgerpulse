using LedgerPulse.Domain.Entities;
using LedgerPulse.Domain.Enums;

namespace LedgerPulse.Application.Abstractions;

public interface IAppDbContext
{
    Task<IReadOnlyList<Tenant>> GetAllTenantsWithPlansAsync(CancellationToken ct = default);
    Task<Tenant?> GetTenantWithPlanAsync(Guid tenantId, CancellationToken ct = default);
    Task<UserMembership?> FindDemoMemberAsync(Guid tenantId, TenantRole role, CancellationToken ct = default);

    Task<IReadOnlyList<UsageEvent>> GetUsageEventsAsync(DateTimeOffset sinceUtc, CancellationToken ct = default);
    Task<int> GetUsageTotalSinceAsync(DateTimeOffset sinceUtc, CancellationToken ct = default);
    void AddUsageEvent(UsageEvent usageEvent);

    Task<IReadOnlyList<Invoice>> GetInvoicesWithLineItemsAsync(CancellationToken ct = default);
    Task<int> GetOpenInvoicesCountAsync(CancellationToken ct = default);

    Task<IReadOnlyList<UserMembership>> GetMembersAsync(CancellationToken ct = default);
    Task<int> GetActiveSeatsCountAsync(CancellationToken ct = default);
    Task<UserMembership?> FindMemberByIdAsync(Guid id, CancellationToken ct = default);
    Task<bool> MemberEmailExistsAsync(string email, CancellationToken ct = default);
    void AddMember(UserMembership member);

    Task<IReadOnlyList<AuditLogEntry>> GetAuditLogsAsync(string? action, string? search, int limit, CancellationToken ct = default);
    void AddAuditLog(AuditLogEntry entry);

    Task<ProcessedWebhook?> FindProcessedWebhookAsync(string idempotencyKey, CancellationToken ct = default);
    void AddProcessedWebhook(ProcessedWebhook webhook);

    Task<int> SaveChangesAsync(CancellationToken ct = default);
    Task<bool> CanConnectAsync(CancellationToken ct = default);
}
