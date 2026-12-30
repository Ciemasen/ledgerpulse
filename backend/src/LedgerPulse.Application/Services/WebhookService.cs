using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Domain.Entities;

namespace LedgerPulse.Application.Services;

public sealed class WebhookService(IAppDbContext db, ITenantContext tenantContext, IClock clock)
{
    public async Task<BillingWebhookResponse> ProcessBillingWebhookAsync(
        string idempotencyKey,
        BillingWebhookRequest request,
        CancellationToken ct = default)
    {
        var normalizedKey = idempotencyKey.Trim();
        var existing = await db.FindProcessedWebhookAsync(normalizedKey, ct);
        if (existing is not null)
        {
            return new BillingWebhookResponse(
                existing.Id,
                existing.IdempotencyKey,
                existing.EventType,
                existing.InvoiceNumber,
                existing.PayloadNote,
                Deduplicated: true,
                existing.ProcessedAtUtc);
        }

        var now = clock.UtcNow;
        var webhook = new ProcessedWebhook
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            IdempotencyKey = normalizedKey,
            EventType = request.EventType.Trim(),
            InvoiceNumber = string.IsNullOrWhiteSpace(request.InvoiceNumber) ? null : request.InvoiceNumber.Trim(),
            PayloadNote = string.IsNullOrWhiteSpace(request.PayloadNote) ? null : request.PayloadNote.Trim(),
            ProcessedAtUtc = now
        };

        db.AddProcessedWebhook(webhook);
        db.AddAuditLog(new AuditLogEntry
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            ActorEmail = tenantContext.ActorEmail ?? "webhook@ledgerpulse.local",
            ActorRole = tenantContext.ActorRole ?? "System",
            Action = "webhook.billing_processed",
            ResourceType = "ProcessedWebhook",
            ResourceId = webhook.Id.ToString(),
            Summary = $"Processed billing webhook '{webhook.EventType}' (key: {webhook.IdempotencyKey}" +
                      (webhook.InvoiceNumber is not null ? $", invoice: {webhook.InvoiceNumber}" : string.Empty) + ").",
            CorrelationId = tenantContext.CorrelationId,
            CreatedAtUtc = now
        });

        await db.SaveChangesAsync(ct);

        return new BillingWebhookResponse(
            webhook.Id,
            webhook.IdempotencyKey,
            webhook.EventType,
            webhook.InvoiceNumber,
            webhook.PayloadNote,
            Deduplicated: false,
            webhook.ProcessedAtUtc);
    }
}
