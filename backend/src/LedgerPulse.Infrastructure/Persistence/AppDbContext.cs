using System.Globalization;
using LedgerPulse.Application.Abstractions;
using LedgerPulse.Domain.Entities;
using LedgerPulse.Domain.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace LedgerPulse.Infrastructure.Persistence;

public sealed class AppDbContext(
    DbContextOptions<AppDbContext> options,
    ITenantContext tenantContext)
    : DbContext(options), IAppDbContext
{
    private readonly ITenantContext _tenantContext = tenantContext;

    public DbSet<PlanTier> PlanTiers => Set<PlanTier>();
    public DbSet<Tenant> Tenants => Set<Tenant>();
    public DbSet<UserMembership> UserMemberships => Set<UserMembership>();
    public DbSet<UsageEvent> UsageEvents => Set<UsageEvent>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<InvoiceLineItem> InvoiceLineItems => Set<InvoiceLineItem>();
    public DbSet<AuditLogEntry> AuditLogEntries => Set<AuditLogEntry>();
    public DbSet<ProcessedWebhook> ProcessedWebhooks => Set<ProcessedWebhook>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<PlanTier>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Name).HasMaxLength(64).IsRequired();
        });

        modelBuilder.Entity<Tenant>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Name).HasMaxLength(128).IsRequired();
            entity.Property(e => e.Slug).HasMaxLength(128).IsRequired();
            entity.Property(e => e.Industry).HasMaxLength(128).IsRequired();
            entity.HasIndex(e => e.Slug).IsUnique();
            entity.HasOne(e => e.PlanTier)
                .WithMany()
                .HasForeignKey(e => e.PlanTierId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<UserMembership>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.FullName).HasMaxLength(128).IsRequired();
            entity.Property(e => e.Email).HasMaxLength(256).IsRequired();
            entity.Property(e => e.Role).HasConversion<string>().HasMaxLength(32);
            entity.Property(e => e.Status).HasMaxLength(32).IsRequired();
            entity.HasIndex(e => new { e.TenantId, e.Email }).IsUnique();
            entity.HasQueryFilter(e => e.TenantId == _tenantContext.TenantId);
        });

        modelBuilder.Entity<UsageEvent>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.EventType).HasMaxLength(128).IsRequired();
            entity.Property(e => e.ActorEmail).HasMaxLength(256).IsRequired();
            entity.Property(e => e.Metadata).HasMaxLength(512);
            entity.HasIndex(e => new { e.TenantId, e.RecordedAtUtc });
            entity.HasQueryFilter(e => e.TenantId == _tenantContext.TenantId);
        });

        modelBuilder.Entity<Invoice>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.InvoiceNumber).HasMaxLength(64).IsRequired();
            entity.Property(e => e.BillingPeriod).HasMaxLength(64).IsRequired();
            entity.Property(e => e.Status).HasMaxLength(32).IsRequired();
            entity.HasIndex(e => new { e.TenantId, e.InvoiceNumber }).IsUnique();
            entity.HasMany(e => e.LineItems)
                .WithOne()
                .HasForeignKey(li => li.InvoiceId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasQueryFilter(e => e.TenantId == _tenantContext.TenantId);
        });

        modelBuilder.Entity<InvoiceLineItem>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.Description).HasMaxLength(256).IsRequired();
        });

        modelBuilder.Entity<AuditLogEntry>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.ActorEmail).HasMaxLength(256).IsRequired();
            entity.Property(e => e.ActorRole).HasMaxLength(32).IsRequired();
            entity.Property(e => e.Action).HasMaxLength(128).IsRequired();
            entity.Property(e => e.ResourceType).HasMaxLength(64).IsRequired();
            entity.Property(e => e.ResourceId).HasMaxLength(128).IsRequired();
            entity.Property(e => e.Summary).HasMaxLength(512).IsRequired();
            entity.Property(e => e.CorrelationId).HasMaxLength(64).IsRequired();
            entity.HasIndex(e => new { e.TenantId, e.CreatedAtUtc });
            entity.HasQueryFilter(e => e.TenantId == _tenantContext.TenantId);
        });

        modelBuilder.Entity<ProcessedWebhook>(entity =>
        {
            entity.HasKey(e => e.Id);
            entity.Property(e => e.IdempotencyKey).HasMaxLength(128).IsRequired();
            entity.Property(e => e.EventType).HasMaxLength(128).IsRequired();
            entity.Property(e => e.InvoiceNumber).HasMaxLength(64);
            entity.Property(e => e.PayloadNote).HasMaxLength(512);
            entity.HasIndex(e => new { e.TenantId, e.IdempotencyKey }).IsUnique();
            entity.HasQueryFilter(e => e.TenantId == _tenantContext.TenantId);
        });

        if (Database.ProviderName == "Microsoft.EntityFrameworkCore.Sqlite")
        {
            var isoUtcConverter = new ValueConverter<DateTimeOffset, string>(
                v => v.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture),
                v => DateTimeOffset.Parse(v, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind));

            foreach (var entityType in modelBuilder.Model.GetEntityTypes())
            {
                foreach (var property in entityType.GetProperties())
                {
                    if (property.ClrType == typeof(DateTimeOffset))
                    {
                        property.SetValueConverter(isoUtcConverter);
                    }
                }
            }
        }
    }

    public async Task<IReadOnlyList<Tenant>> GetAllTenantsWithPlansAsync(CancellationToken ct = default)
        => await Tenants
            .AsNoTracking()
            .Include(t => t.PlanTier)
            .OrderBy(t => t.Name)
            .ToListAsync(ct);

    public async Task<Tenant?> GetTenantWithPlanAsync(Guid tenantId, CancellationToken ct = default)
        => await Tenants
            .AsNoTracking()
            .Include(t => t.PlanTier)
            .FirstOrDefaultAsync(t => t.Id == tenantId, ct);

    public async Task<UserMembership?> FindDemoMemberAsync(Guid tenantId, TenantRole role, CancellationToken ct = default)
        => await UserMemberships
            .IgnoreQueryFilters()
            .AsNoTracking()
            .Where(m => m.TenantId == tenantId && m.Role == role)
            .OrderBy(m => m.JoinedAtUtc)
            .FirstOrDefaultAsync(ct);

    public async Task<IReadOnlyList<UsageEvent>> GetUsageEventsAsync(DateTimeOffset sinceUtc, CancellationToken ct = default)
        => await UsageEvents
            .AsNoTracking()
            .Where(e => e.RecordedAtUtc >= sinceUtc)
            .OrderByDescending(e => e.RecordedAtUtc)
            .ToListAsync(ct);

    public async Task<int> GetUsageTotalSinceAsync(DateTimeOffset sinceUtc, CancellationToken ct = default)
        => await UsageEvents
            .AsNoTracking()
            .Where(e => e.RecordedAtUtc >= sinceUtc)
            .SumAsync(e => (int?)e.Quantity, ct) ?? 0;

    public void AddUsageEvent(UsageEvent usageEvent) => UsageEvents.Add(usageEvent);

    public async Task<IReadOnlyList<Invoice>> GetInvoicesWithLineItemsAsync(CancellationToken ct = default)
        => await Invoices
            .AsNoTracking()
            .Include(i => i.LineItems)
            .OrderByDescending(i => i.IssuedAtUtc)
            .ToListAsync(ct);

    public async Task<int> GetOpenInvoicesCountAsync(CancellationToken ct = default)
        => await Invoices
            .AsNoTracking()
            .CountAsync(i => i.Status == "Open" || i.Status == "Draft", ct);

    public async Task<IReadOnlyList<UserMembership>> GetMembersAsync(CancellationToken ct = default)
        => await UserMemberships
            .AsNoTracking()
            .OrderBy(m => m.JoinedAtUtc)
            .ToListAsync(ct);

    public async Task<int> GetActiveSeatsCountAsync(CancellationToken ct = default)
        => await UserMemberships
            .AsNoTracking()
            .CountAsync(ct);

    public async Task<UserMembership?> FindMemberByIdAsync(Guid id, CancellationToken ct = default)
        => await UserMemberships.FirstOrDefaultAsync(m => m.Id == id, ct);

    public async Task<bool> MemberEmailExistsAsync(string email, CancellationToken ct = default)
        => await UserMemberships
            .AsNoTracking()
            .AnyAsync(m => m.Email.ToLower() == email.ToLower(), ct);

    public void AddMember(UserMembership member) => UserMemberships.Add(member);

    public async Task<IReadOnlyList<AuditLogEntry>> GetAuditLogsAsync(
        string? action,
        string? search,
        int limit,
        CancellationToken ct = default)
    {
        IQueryable<AuditLogEntry> query = AuditLogEntries.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(action))
        {
            var actionTrimmed = action.Trim();
            query = query.Where(a => a.Action == actionTrimmed);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(a =>
                a.Summary.ToLower().Contains(term) ||
                a.ActorEmail.ToLower().Contains(term) ||
                a.Action.ToLower().Contains(term) ||
                a.ResourceType.ToLower().Contains(term) ||
                a.CorrelationId.ToLower().Contains(term));
        }

        return await query
            .OrderByDescending(a => a.CreatedAtUtc)
            .Take(limit)
            .ToListAsync(ct);
    }

    public void AddAuditLog(AuditLogEntry entry) => AuditLogEntries.Add(entry);

    public async Task<ProcessedWebhook?> FindProcessedWebhookAsync(string idempotencyKey, CancellationToken ct = default)
        => await ProcessedWebhooks
            .AsNoTracking()
            .FirstOrDefaultAsync(w => w.IdempotencyKey == idempotencyKey, ct);

    public void AddProcessedWebhook(ProcessedWebhook webhook) => ProcessedWebhooks.Add(webhook);

    public Task<bool> CanConnectAsync(CancellationToken ct = default)
        => Database.CanConnectAsync(ct);
}
