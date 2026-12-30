using LedgerPulse.Application.Abstractions;
using LedgerPulse.Domain.Entities;
using LedgerPulse.Domain.Enums;
using LedgerPulse.Domain.Services;
using Microsoft.EntityFrameworkCore;

namespace LedgerPulse.Infrastructure.Persistence;

public static class DemoDataSeeder
{
    public static readonly Guid NorthstarTenantId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    public static readonly Guid HarborviewTenantId = Guid.Parse("22222222-2222-2222-2222-222222222222");

    public static readonly Guid GrowthPlanId = Guid.Parse("aaaa1111-1111-1111-1111-111111111111");
    public static readonly Guid EnterprisePlanId = Guid.Parse("aaaa2222-2222-2222-2222-222222222222");

    public static async Task SeedAsync(AppDbContext db, IClock clock, CancellationToken ct = default)
    {
        if (await db.Tenants.IgnoreQueryFilters().AnyAsync(ct))
        {
            return;
        }

        var now = clock.UtcNow;

        var growthPlan = new PlanTier
        {
            Id = GrowthPlanId,
            Name = "Growth",
            BasePriceCents = 49900,
            IncludedEvents = 10000,
            OveragePerThousandCents = 1500,
            SeatLimit = 25
        };

        var enterprisePlan = new PlanTier
        {
            Id = EnterprisePlanId,
            Name = "Enterprise",
            BasePriceCents = 149900,
            IncludedEvents = 50000,
            OveragePerThousandCents = 1000,
            SeatLimit = 100
        };

        db.PlanTiers.AddRange(growthPlan, enterprisePlan);

        var northstar = new Tenant
        {
            Id = NorthstarTenantId,
            Name = "Northstar Logistics",
            Slug = "northstar-logistics",
            Industry = "Supply Chain & Freight",
            PlanTierId = GrowthPlanId,
            CreatedAtUtc = now.AddMonths(-8)
        };

        var harborview = new Tenant
        {
            Id = HarborviewTenantId,
            Name = "Harborview Health",
            Slug = "harborview-health",
            Industry = "Clinical Operations",
            PlanTierId = EnterprisePlanId,
            CreatedAtUtc = now.AddMonths(-11)
        };

        db.Tenants.AddRange(northstar, harborview);

        SeedNorthstar(db, growthPlan, now);
        SeedHarborview(db, enterprisePlan, now);

        await db.SaveChangesAsync(ct);
    }

    private static void SeedNorthstar(AppDbContext db, PlanTier plan, DateTimeOffset now)
    {
        var members = new[]
        {
            new UserMembership
            {
                Id = Guid.Parse("11111111-0001-0001-0001-000000000001"),
                TenantId = NorthstarTenantId,
                FullName = "Elena Rostova",
                Email = "elena.rostova@northstar-logistics.io",
                Role = TenantRole.Owner,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-8)
            },
            new UserMembership
            {
                Id = Guid.Parse("11111111-0001-0001-0001-000000000002"),
                TenantId = NorthstarTenantId,
                FullName = "Marcus Chen",
                Email = "marcus.chen@northstar-logistics.io",
                Role = TenantRole.Admin,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-6)
            },
            new UserMembership
            {
                Id = Guid.Parse("11111111-0001-0001-0001-000000000003"),
                TenantId = NorthstarTenantId,
                FullName = "Priya Nair",
                Email = "priya.nair@northstar-logistics.io",
                Role = TenantRole.Member,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-4)
            },
            new UserMembership
            {
                Id = Guid.Parse("11111111-0001-0001-0001-000000000004"),
                TenantId = NorthstarTenantId,
                FullName = "David Okafor",
                Email = "david.okafor@northstar-logistics.io",
                Role = TenantRole.Viewer,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-2)
            }
        };
        db.UserMemberships.AddRange(members);

        // 14 days totaling exactly 8,650 events
        int[] dailyCounts = [540, 610, 580, 650, 720, 490, 460, 640, 680, 710, 620, 670, 590, 690];
        string[] eventTypes = ["shipment.tracked", "manifest.validated", "route.optimized", "customs.cleared"];

        for (var i = 0; i < dailyCounts.Length; i++)
        {
            var dayOffset = dailyCounts.Length - 1 - i;
            var timestamp = now.AddDays(-dayOffset).AddHours(-2);
            db.UsageEvents.Add(new UsageEvent
            {
                Id = Guid.NewGuid(),
                TenantId = NorthstarTenantId,
                EventType = eventTypes[i % eventTypes.Length],
                Quantity = dailyCounts[i],
                ActorEmail = members[i % 3].Email,
                Metadata = $"region=us-midwest;batch=ns-{i + 1:D2}",
                RecordedAtUtc = timestamp
            });
        }

        var prevTwo = now.AddMonths(-2);
        var prevOne = now.AddMonths(-1);

        db.Invoices.AddRange(
            CreateInvoice(
                NorthstarTenantId,
                "INV-NS-2026-10",
                prevTwo.ToString("yyyy-MM"),
                "Paid",
                plan,
                9120,
                prevTwo,
                prevTwo.AddDays(15)),
            CreateInvoice(
                NorthstarTenantId,
                "INV-NS-2026-11",
                prevOne.ToString("yyyy-MM"),
                "Paid",
                plan,
                11400,
                prevOne,
                prevOne.AddDays(15)),
            CreateInvoice(
                NorthstarTenantId,
                "INV-NS-2026-12",
                now.ToString("yyyy-MM"),
                "Open",
                plan,
                8650,
                now.AddDays(-1),
                now.AddDays(14)));

        db.AuditLogEntries.AddRange(
            CreateAudit(NorthstarTenantId, "elena.rostova@northstar-logistics.io", "Owner", "tenant.plan_verified", "PlanTier", GrowthPlanId.ToString(), "Verified Growth tier billing thresholds (10,000 included events).", "corr-ns-1001", now.AddDays(-12)),
            CreateAudit(NorthstarTenantId, "marcus.chen@northstar-logistics.io", "Admin", "member.invited", "UserMembership", members[3].Id.ToString(), "Invited David Okafor with Viewer role for finance reporting.", "corr-ns-1002", now.AddDays(-9)),
            CreateAudit(NorthstarTenantId, "priya.nair@northstar-logistics.io", "Member", "usage.recorded", "UsageEvent", "batch-ns-07", "Ingested freight telemetry batch for US Midwest corridor.", "corr-ns-1003", now.AddDays(-6)),
            CreateAudit(NorthstarTenantId, "marcus.chen@northstar-logistics.io", "Admin", "webhook.billing_processed", "ProcessedWebhook", "evt_ns_nov_paid", "Settled invoice INV-NS-2026-11 via Stripe ACH webhook.", "corr-ns-1004", now.AddDays(-4)),
            CreateAudit(NorthstarTenantId, "elena.rostova@northstar-logistics.io", "Owner", "security.policy_updated", "Tenant", NorthstarTenantId.ToString(), "Enforced strict tenant header verification on API gateway.", "corr-ns-1005", now.AddDays(-2)),
            CreateAudit(NorthstarTenantId, "priya.nair@northstar-logistics.io", "Member", "usage.recorded", "UsageEvent", "batch-ns-14", "Recorded 690 manifest.validated events from customs pipeline.", "corr-ns-1006", now.AddHours(-3)));
    }

    private static void SeedHarborview(AppDbContext db, PlanTier plan, DateTimeOffset now)
    {
        var members = new[]
        {
            new UserMembership
            {
                Id = Guid.Parse("22222222-0002-0002-0002-000000000001"),
                TenantId = HarborviewTenantId,
                FullName = "Dr. Claire Bennett",
                Email = "claire.bennett@harborviewhealth.org",
                Role = TenantRole.Owner,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-11)
            },
            new UserMembership
            {
                Id = Guid.Parse("22222222-0002-0002-0002-000000000002"),
                TenantId = HarborviewTenantId,
                FullName = "Samuel Ortiz",
                Email = "samuel.ortiz@harborviewhealth.org",
                Role = TenantRole.Admin,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-9)
            },
            new UserMembership
            {
                Id = Guid.Parse("22222222-0002-0002-0002-000000000003"),
                TenantId = HarborviewTenantId,
                FullName = "Hannah Kim",
                Email = "hannah.kim@harborviewhealth.org",
                Role = TenantRole.Member,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-7)
            },
            new UserMembership
            {
                Id = Guid.Parse("22222222-0002-0002-0002-000000000004"),
                TenantId = HarborviewTenantId,
                FullName = "Liam Gallagher",
                Email = "liam.gallagher@harborviewhealth.org",
                Role = TenantRole.Member,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-5)
            },
            new UserMembership
            {
                Id = Guid.Parse("22222222-0002-0002-0002-000000000005"),
                TenantId = HarborviewTenantId,
                FullName = "Nadia Al-Mansoor",
                Email = "nadia.almansoor@harborviewhealth.org",
                Role = TenantRole.Viewer,
                Status = "Active",
                JoinedAtUtc = now.AddMonths(-3)
            }
        };
        db.UserMemberships.AddRange(members);

        // 14 days totaling exactly 53,400 events (3,400 overage events!)
        int[] dailyCounts = [3400, 3650, 3800, 3950, 4100, 3200, 3100, 3900, 4050, 4200, 3950, 4150, 3850, 4100];
        string[] eventTypes = ["hl7.message_ingested", "lab.result_synced", "claim.adjudicated", "ehr.audit_exported"];

        for (var i = 0; i < dailyCounts.Length; i++)
        {
            var dayOffset = dailyCounts.Length - 1 - i;
            var timestamp = now.AddDays(-dayOffset).AddHours(-1);
            db.UsageEvents.Add(new UsageEvent
            {
                Id = Guid.NewGuid(),
                TenantId = HarborviewTenantId,
                EventType = eventTypes[i % eventTypes.Length],
                Quantity = dailyCounts[i],
                ActorEmail = members[i % 4].Email,
                Metadata = $"cluster=hipaa-east-01;batch=hv-{i + 1:D2}",
                RecordedAtUtc = timestamp
            });
        }

        var prevTwo = now.AddMonths(-2);
        var prevOne = now.AddMonths(-1);

        db.Invoices.AddRange(
            CreateInvoice(
                HarborviewTenantId,
                "INV-HV-2026-10",
                prevTwo.ToString("yyyy-MM"),
                "Paid",
                plan,
                47800,
                prevTwo,
                prevTwo.AddDays(30)),
            CreateInvoice(
                HarborviewTenantId,
                "INV-HV-2026-11",
                prevOne.ToString("yyyy-MM"),
                "Paid",
                plan,
                51250,
                prevOne,
                prevOne.AddDays(30)),
            CreateInvoice(
                HarborviewTenantId,
                "INV-HV-2026-12",
                now.ToString("yyyy-MM"),
                "Open",
                plan,
                53400,
                now.AddDays(-1),
                now.AddDays(29)));

        db.AuditLogEntries.AddRange(
            CreateAudit(HarborviewTenantId, "claire.bennett@harborviewhealth.org", "Owner", "tenant.plan_verified", "PlanTier", EnterprisePlanId.ToString(), "Confirmed Enterprise SLA tier with 50,000 included monthly events.", "corr-hv-2001", now.AddDays(-13)),
            CreateAudit(HarborviewTenantId, "samuel.ortiz@harborviewhealth.org", "Admin", "member.invited", "UserMembership", members[4].Id.ToString(), "Provisioned compliance auditor Nadia Al-Mansoor with Viewer access.", "corr-hv-2002", now.AddDays(-10)),
            CreateAudit(HarborviewTenantId, "hannah.kim@harborviewhealth.org", "Member", "usage.recorded", "UsageEvent", "batch-hv-08", "Processed 3,900 HL7 clinical intake messages.", "corr-hv-2003", now.AddDays(-7)),
            CreateAudit(HarborviewTenantId, "samuel.ortiz@harborviewhealth.org", "Admin", "webhook.billing_processed", "ProcessedWebhook", "evt_hv_nov_paid", "Reconciled Enterprise wire settlement for INV-HV-2026-11.", "corr-hv-2004", now.AddDays(-5)),
            CreateAudit(HarborviewTenantId, "liam.gallagher@harborviewhealth.org", "Member", "usage.recorded", "UsageEvent", "batch-hv-12", "Quota threshold 100% crossed; metered overage billing active.", "corr-hv-2005", now.AddDays(-2)),
            CreateAudit(HarborviewTenantId, "claire.bennett@harborviewhealth.org", "Owner", "audit.export_requested", "AuditLogEntry", "hipaa-q4", "Reviewed quarterly clinical operations access ledger.", "corr-hv-2006", now.AddHours(-2)));
    }

    private static Invoice CreateInvoice(
        Guid tenantId,
        string invoiceNumber,
        string billingPeriod,
        string status,
        PlanTier plan,
        int meteredEvents,
        DateTimeOffset issuedAtUtc,
        DateTimeOffset dueAtUtc)
    {
        var summary = BillingCalculator.Calculate(
            plan.BasePriceCents,
            meteredEvents,
            plan.IncludedEvents,
            plan.OveragePerThousandCents);

        var invoiceId = Guid.NewGuid();
        var lineItems = new List<InvoiceLineItem>
        {
            new()
            {
                Id = Guid.NewGuid(),
                InvoiceId = invoiceId,
                Description = $"{plan.Name} Plan Subscription ({plan.IncludedEvents:N0} events included)",
                Quantity = 1,
                UnitPriceCents = plan.BasePriceCents,
                AmountCents = plan.BasePriceCents
            }
        };

        if (summary.OverageEvents > 0)
        {
            var blocks = (int)Math.Ceiling(summary.OverageEvents / 1000.0);
            lineItems.Add(new InvoiceLineItem
            {
                Id = Guid.NewGuid(),
                InvoiceId = invoiceId,
                Description = $"Metered Overage ({summary.OverageEvents:N0} events billed per 1,000)",
                Quantity = blocks,
                UnitPriceCents = plan.OveragePerThousandCents,
                AmountCents = summary.OverageAmountCents
            });
        }

        return new Invoice
        {
            Id = invoiceId,
            TenantId = tenantId,
            InvoiceNumber = invoiceNumber,
            BillingPeriod = billingPeriod,
            Status = status,
            BaseAmountCents = summary.BaseAmountCents,
            MeteredEvents = summary.TotalEvents,
            IncludedEvents = summary.IncludedEvents,
            OverageEvents = summary.OverageEvents,
            OverageAmountCents = summary.OverageAmountCents,
            TotalAmountCents = summary.TotalAmountCents,
            IssuedAtUtc = issuedAtUtc,
            DueAtUtc = dueAtUtc,
            LineItems = lineItems
        };
    }

    private static AuditLogEntry CreateAudit(
        Guid tenantId,
        string actorEmail,
        string actorRole,
        string action,
        string resourceType,
        string resourceId,
        string summary,
        string correlationId,
        DateTimeOffset createdAtUtc) => new()
    {
        Id = Guid.NewGuid(),
        TenantId = tenantId,
        ActorEmail = actorEmail,
        ActorRole = actorRole,
        Action = action,
        ResourceType = resourceType,
        ResourceId = resourceId,
        Summary = summary,
        CorrelationId = correlationId,
        CreatedAtUtc = createdAtUtc
    };
}
