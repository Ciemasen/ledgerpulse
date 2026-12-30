using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Domain.Enums;

namespace LedgerPulse.Application.Services;

public sealed class AuthService(IAppDbContext db, ITokenService tokenService)
{
    public async Task<DemoTenantsResponse> GetDemoTenantsAsync(CancellationToken ct = default)
    {
        var tenants = await db.GetAllTenantsWithPlansAsync(ct);
        var summaries = tenants
            .Select(t => new TenantSummaryDto(t.Id, t.Name, t.Slug, t.PlanTier.Name, t.Industry))
            .ToList();

        return new DemoTenantsResponse(DemoMode: true, Tenants: summaries);
    }

    public async Task<DemoSessionResponse?> CreateDemoSessionAsync(
        DemoSessionRequest request,
        CancellationToken ct = default)
    {
        if (!Enum.TryParse<TenantRole>(request.Role, ignoreCase: true, out var role))
        {
            return null;
        }

        var tenant = await db.GetTenantWithPlanAsync(request.TenantId, ct);
        if (tenant is null)
        {
            return null;
        }

        var member = await db.FindDemoMemberAsync(tenant.Id, role, ct);
        var userId = member?.Id ?? Guid.NewGuid();
        var email = member?.Email ?? $"{role.ToString().ToLowerInvariant()}@{tenant.Slug}.demo";
        var fullName = member?.FullName ?? $"{tenant.Name} {role}";

        var tokenResult = tokenService.CreateToken(userId, email, fullName, role, tenant.Id);

        return new DemoSessionResponse(
            Token: tokenResult.Token,
            ExpiresAtUtc: tokenResult.ExpiresAtUtc,
            User: new DemoSessionUserDto(userId, email, fullName, role.ToString()),
            Tenant: new TenantSummaryDto(tenant.Id, tenant.Name, tenant.Slug, tenant.PlanTier.Name, tenant.Industry));
    }
}
