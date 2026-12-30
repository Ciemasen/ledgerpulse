namespace LedgerPulse.Domain.Entities;

public sealed class PlanTier
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public int BasePriceCents { get; set; }
    public int IncludedEvents { get; set; }
    public int OveragePerThousandCents { get; set; }
    public int SeatLimit { get; set; }
}

public sealed class Tenant
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Slug { get; set; } = string.Empty;
    public string Industry { get; set; } = string.Empty;
    public Guid PlanTierId { get; set; }
    public PlanTier PlanTier { get; set; } = null!;
    public DateTimeOffset CreatedAtUtc { get; set; }
}
