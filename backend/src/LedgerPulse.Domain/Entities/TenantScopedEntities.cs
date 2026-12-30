using LedgerPulse.Domain.Common;
using LedgerPulse.Domain.Enums;

namespace LedgerPulse.Domain.Entities;

public sealed class UserMembership : ITenantScoped
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public TenantRole Role { get; set; }
    public string Status { get; set; } = "Active";
    public DateTimeOffset JoinedAtUtc { get; set; }
}

public sealed class UsageEvent : ITenantScoped
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string EventType { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public string ActorEmail { get; set; } = string.Empty;
    public string? Metadata { get; set; }
    public DateTimeOffset RecordedAtUtc { get; set; }
}

public sealed class Invoice : ITenantScoped
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string InvoiceNumber { get; set; } = string.Empty;
    public string BillingPeriod { get; set; } = string.Empty;
    public string Status { get; set; } = "Open";
    public int BaseAmountCents { get; set; }
    public int MeteredEvents { get; set; }
    public int IncludedEvents { get; set; }
    public int OverageEvents { get; set; }
    public int OverageAmountCents { get; set; }
    public int TotalAmountCents { get; set; }
    public DateTimeOffset IssuedAtUtc { get; set; }
    public DateTimeOffset DueAtUtc { get; set; }
    public List<InvoiceLineItem> LineItems { get; set; } = [];
}

public sealed class InvoiceLineItem
{
    public Guid Id { get; set; }
    public Guid InvoiceId { get; set; }
    public string Description { get; set; } = string.Empty;
    public int Quantity { get; set; }
    public int UnitPriceCents { get; set; }
    public int AmountCents { get; set; }
}

public sealed class AuditLogEntry : ITenantScoped
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string ActorEmail { get; set; } = string.Empty;
    public string ActorRole { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string ResourceType { get; set; } = string.Empty;
    public string ResourceId { get; set; } = string.Empty;
    public string Summary { get; set; } = string.Empty;
    public string CorrelationId { get; set; } = string.Empty;
    public DateTimeOffset CreatedAtUtc { get; set; }
}

public sealed class ProcessedWebhook : ITenantScoped
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string IdempotencyKey { get; set; } = string.Empty;
    public string EventType { get; set; } = string.Empty;
    public string? InvoiceNumber { get; set; }
    public string? PayloadNote { get; set; }
    public DateTimeOffset ProcessedAtUtc { get; set; }
}
