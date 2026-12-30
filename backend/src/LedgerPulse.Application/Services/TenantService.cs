using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Domain.Services;

namespace LedgerPulse.Application.Services;

public sealed class TenantService(IAppDbContext db, ITenantContext tenantContext, IClock clock)
{
    public async Task<TenantOverviewResponse?> GetCurrentTenantOverviewAsync(CancellationToken ct = default)
    {
        var tenant = await db.GetTenantWithPlanAsync(tenantContext.TenantId, ct);
        if (tenant is null)
        {
            return null;
        }

        var windowStart = clock.UtcNow.Date.AddDays(-29);
        var currentMonthEvents = await db.GetUsageTotalSinceAsync(windowStart, ct);
        var activeSeats = await db.GetActiveSeatsCountAsync(ct);
        var openInvoicesCount = await db.GetOpenInvoicesCountAsync(ct);

        var billing = BillingCalculator.Calculate(
            tenant.PlanTier.BasePriceCents,
            currentMonthEvents,
            tenant.PlanTier.IncludedEvents,
            tenant.PlanTier.OveragePerThousandCents);

        var quotaUtilization = BillingCalculator.CalculateQuotaUtilizationPercent(
            currentMonthEvents,
            tenant.PlanTier.IncludedEvents);

        return new TenantOverviewResponse(
            Id: tenant.Id,
            Name: tenant.Name,
            Slug: tenant.Slug,
            Industry: tenant.Industry,
            Plan: new TenantPlanDto(
                tenant.PlanTier.Name,
                tenant.PlanTier.BasePriceCents,
                tenant.PlanTier.IncludedEvents,
                tenant.PlanTier.OveragePerThousandCents,
                tenant.PlanTier.SeatLimit),
            Stats: new TenantStatsDto(
                ActiveSeats: activeSeats,
                CurrentMonthEvents: currentMonthEvents,
                QuotaUtilizationPercent: quotaUtilization,
                ProjectedTotalCents: billing.TotalAmountCents,
                ProjectedOverageCents: billing.OverageAmountCents,
                OpenInvoicesCount: openInvoicesCount));
    }
}
