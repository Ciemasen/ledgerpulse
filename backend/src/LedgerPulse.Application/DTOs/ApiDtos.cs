namespace LedgerPulse.Application.DTOs;

public sealed record TenantSummaryDto(
    Guid Id,
    string Name,
    string Slug,
    string PlanName,
    string Industry);

public sealed record DemoTenantsResponse(
    bool DemoMode,
    IReadOnlyList<TenantSummaryDto> Tenants);

public sealed record DemoSessionRequest(
    Guid TenantId,
    string Role);

public sealed record DemoSessionUserDto(
    Guid Id,
    string Email,
    string FullName,
    string Role);

public sealed record DemoSessionResponse(
    string Token,
    DateTimeOffset ExpiresAtUtc,
    DemoSessionUserDto User,
    TenantSummaryDto Tenant);

public sealed record TenantPlanDto(
    string Name,
    int BasePriceCents,
    int IncludedEvents,
    int OveragePerThousandCents,
    int SeatLimit);

public sealed record TenantStatsDto(
    int ActiveSeats,
    int CurrentMonthEvents,
    double QuotaUtilizationPercent,
    int ProjectedTotalCents,
    int ProjectedOverageCents,
    int OpenInvoicesCount);

public sealed record TenantOverviewResponse(
    Guid Id,
    string Name,
    string Slug,
    string Industry,
    TenantPlanDto Plan,
    TenantStatsDto Stats);

public sealed record DailyUsagePointDto(
    string Date,
    int EventCount);

public sealed record UsageEventDto(
    Guid Id,
    string EventType,
    int Quantity,
    string ActorEmail,
    string? Metadata,
    DateTimeOffset RecordedAtUtc);

public sealed record UsageResponse(
    int TotalEvents,
    int IncludedEvents,
    int OverageEvents,
    int EstimatedOverageCents,
    IReadOnlyList<DailyUsagePointDto> DailySeries,
    IReadOnlyList<UsageEventDto> RecentEvents);

public sealed record RecordUsageRequest(
    string EventType,
    int Quantity,
    string? Metadata);

public sealed record InvoiceLineItemDto(
    string Description,
    int Quantity,
    int UnitPriceCents,
    int AmountCents);

public sealed record InvoiceDto(
    Guid Id,
    string InvoiceNumber,
    string BillingPeriod,
    string Status,
    int BaseAmountCents,
    int MeteredEvents,
    int IncludedEvents,
    int OverageEvents,
    int OverageAmountCents,
    int TotalAmountCents,
    DateTimeOffset IssuedAtUtc,
    DateTimeOffset DueAtUtc,
    IReadOnlyList<InvoiceLineItemDto> LineItems);

public sealed record MemberDto(
    Guid Id,
    string FullName,
    string Email,
    string Role,
    string Status,
    DateTimeOffset JoinedAtUtc);

public sealed record InviteMemberRequest(
    string FullName,
    string Email,
    string Role);

public sealed record UpdateMemberRoleRequest(
    string Role);

public sealed record AuditLogDto(
    Guid Id,
    string ActorEmail,
    string ActorRole,
    string Action,
    string ResourceType,
    string ResourceId,
    string Summary,
    string CorrelationId,
    DateTimeOffset CreatedAtUtc);

public sealed record BillingWebhookRequest(
    string EventType,
    string? InvoiceNumber,
    string? PayloadNote);

public sealed record BillingWebhookResponse(
    Guid Id,
    string IdempotencyKey,
    string EventType,
    string? InvoiceNumber,
    string? PayloadNote,
    bool Deduplicated,
    DateTimeOffset ProcessedAtUtc);
