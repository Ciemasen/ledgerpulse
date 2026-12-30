using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Domain.Entities;
using LedgerPulse.Domain.Services;

namespace LedgerPulse.Application.Services;

public sealed class UsageService(IAppDbContext db, ITenantContext tenantContext, IClock clock)
{
    public async Task<UsageResponse?> GetUsageAsync(int days = 14, CancellationToken ct = default)
    {
        var clampedDays = Math.Clamp(days, 1, 90);
        var tenant = await db.GetTenantWithPlanAsync(tenantContext.TenantId, ct);
        if (tenant is null)
        {
            return null;
        }

        var today = clock.UtcNow.UtcDateTime.Date;
        var startDate = today.AddDays(-(clampedDays - 1));
        var sinceUtc = new DateTimeOffset(startDate, TimeSpan.Zero);

        var events = await db.GetUsageEventsAsync(sinceUtc, ct);
        var totalEvents = events.Sum(e => e.Quantity);

        var billing = BillingCalculator.Calculate(
            tenant.PlanTier.BasePriceCents,
            totalEvents,
            tenant.PlanTier.IncludedEvents,
            tenant.PlanTier.OveragePerThousandCents);

        var totalsByDate = events
            .GroupBy(e => e.RecordedAtUtc.UtcDateTime.Date)
            .ToDictionary(g => g.Key, g => g.Sum(e => e.Quantity));

        var dailySeries = new List<DailyUsagePointDto>(clampedDays);
        for (var i = 0; i < clampedDays; i++)
        {
            var day = startDate.AddDays(i);
            totalsByDate.TryGetValue(day, out var count);
            dailySeries.Add(new DailyUsagePointDto(day.ToString("yyyy-MM-dd"), count));
        }

        var recentEvents = events
            .OrderByDescending(e => e.RecordedAtUtc)
            .Take(25)
            .Select(e => new UsageEventDto(
                e.Id,
                e.EventType,
                e.Quantity,
                e.ActorEmail,
                e.Metadata,
                e.RecordedAtUtc))
            .ToList();

        return new UsageResponse(
            TotalEvents: totalEvents,
            IncludedEvents: tenant.PlanTier.IncludedEvents,
            OverageEvents: billing.OverageEvents,
            EstimatedOverageCents: billing.OverageAmountCents,
            DailySeries: dailySeries,
            RecentEvents: recentEvents);
    }

    public async Task<UsageEventDto> RecordUsageAsync(RecordUsageRequest request, CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        var actorEmail = tenantContext.ActorEmail ?? "system@ledgerpulse.local";
        var actorRole = tenantContext.ActorRole ?? "System";

        var usageEvent = new UsageEvent
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            EventType = request.EventType.Trim(),
            Quantity = request.Quantity,
            ActorEmail = actorEmail,
            Metadata = string.IsNullOrWhiteSpace(request.Metadata) ? null : request.Metadata.Trim(),
            RecordedAtUtc = now
        };

        db.AddUsageEvent(usageEvent);
        db.AddAuditLog(new AuditLogEntry
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            ActorEmail = actorEmail,
            ActorRole = actorRole,
            Action = "usage.recorded",
            ResourceType = "UsageEvent",
            ResourceId = usageEvent.Id.ToString(),
            Summary = $"Recorded {usageEvent.Quantity:N0} '{usageEvent.EventType}' metered events.",
            CorrelationId = tenantContext.CorrelationId,
            CreatedAtUtc = now
        });

        await db.SaveChangesAsync(ct);

        return new UsageEventDto(
            usageEvent.Id,
            usageEvent.EventType,
            usageEvent.Quantity,
            usageEvent.ActorEmail,
            usageEvent.Metadata,
            usageEvent.RecordedAtUtc);
    }
}
