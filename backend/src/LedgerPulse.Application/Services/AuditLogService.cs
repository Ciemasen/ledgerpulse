using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;

namespace LedgerPulse.Application.Services;

public sealed class AuditLogService(IAppDbContext db)
{
    public async Task<IReadOnlyList<AuditLogDto>> GetAuditLogsAsync(
        string? action,
        string? search,
        int limit = 50,
        CancellationToken ct = default)
    {
        var clampedLimit = Math.Clamp(limit, 1, 200);
        var entries = await db.GetAuditLogsAsync(action, search, clampedLimit, ct);

        return entries
            .Select(e => new AuditLogDto(
                e.Id,
                e.ActorEmail,
                e.ActorRole,
                e.Action,
                e.ResourceType,
                e.ResourceId,
                e.Summary,
                e.CorrelationId,
                e.CreatedAtUtc))
            .ToList();
    }
}
