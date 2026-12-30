using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Domain.Services;

namespace LedgerPulse.Application.Services;

public sealed class InvoiceService(IAppDbContext db, ITenantContext tenantContext, IClock clock)
{
    public async Task<IReadOnlyList<InvoiceDto>> GetInvoicesAsync(CancellationToken ct = default)
    {
        var tenant = await db.GetTenantWithPlanAsync(tenantContext.TenantId, ct);
        var invoices = await db.GetInvoicesWithLineItemsAsync(ct);

        if (tenant is null)
        {
            return [];
        }

        var windowStart = clock.UtcNow.Date.AddDays(-29);
        var liveEvents = await db.GetUsageTotalSinceAsync(windowStart, ct);
        var liveBilling = BillingCalculator.Calculate(
            tenant.PlanTier.BasePriceCents,
            liveEvents,
            tenant.PlanTier.IncludedEvents,
            tenant.PlanTier.OveragePerThousandCents);

        var results = new List<InvoiceDto>(invoices.Count);
        foreach (var inv in invoices)
        {
            if (string.Equals(inv.Status, "Open", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(inv.Status, "Draft", StringComparison.OrdinalIgnoreCase))
            {
                var lineItems = new List<InvoiceLineItemDto>
                {
                    new(
                        $"{tenant.PlanTier.Name} Plan Subscription ({tenant.PlanTier.IncludedEvents:N0} events included)",
                        1,
                        tenant.PlanTier.BasePriceCents,
                        tenant.PlanTier.BasePriceCents)
                };

                if (liveBilling.OverageEvents > 0)
                {
                    var blocks = (int)Math.Ceiling(liveBilling.OverageEvents / 1000.0);
                    lineItems.Add(new InvoiceLineItemDto(
                        $"Metered Overage ({liveBilling.OverageEvents:N0} events billed per 1,000)",
                        blocks,
                        tenant.PlanTier.OveragePerThousandCents,
                        liveBilling.OverageAmountCents));
                }

                results.Add(new InvoiceDto(
                    inv.Id,
                    inv.InvoiceNumber,
                    inv.BillingPeriod,
                    inv.Status,
                    liveBilling.BaseAmountCents,
                    liveBilling.TotalEvents,
                    liveBilling.IncludedEvents,
                    liveBilling.OverageEvents,
                    liveBilling.OverageAmountCents,
                    liveBilling.TotalAmountCents,
                    inv.IssuedAtUtc,
                    inv.DueAtUtc,
                    lineItems));
            }
            else
            {
                results.Add(new InvoiceDto(
                    inv.Id,
                    inv.InvoiceNumber,
                    inv.BillingPeriod,
                    inv.Status,
                    inv.BaseAmountCents,
                    inv.MeteredEvents,
                    inv.IncludedEvents,
                    inv.OverageEvents,
                    inv.OverageAmountCents,
                    inv.TotalAmountCents,
                    inv.IssuedAtUtc,
                    inv.DueAtUtc,
                    inv.LineItems
                        .Select(li => new InvoiceLineItemDto(
                            li.Description,
                            li.Quantity,
                            li.UnitPriceCents,
                            li.AmountCents))
                        .ToList()));
            }
        }

        return results;
    }
}
