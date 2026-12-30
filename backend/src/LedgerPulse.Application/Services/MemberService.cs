using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Domain.Entities;
using LedgerPulse.Domain.Enums;

namespace LedgerPulse.Application.Services;

public sealed class MemberService(IAppDbContext db, ITenantContext tenantContext, IClock clock)
{
    public async Task<IReadOnlyList<MemberDto>> GetMembersAsync(CancellationToken ct = default)
    {
        var members = await db.GetMembersAsync(ct);
        return members
            .Select(m => new MemberDto(m.Id, m.FullName, m.Email, m.Role.ToString(), m.Status, m.JoinedAtUtc))
            .ToList();
    }

    public async Task<(MemberDto? Member, string? Error)> InviteMemberAsync(
        InviteMemberRequest request,
        CancellationToken ct = default)
    {
        if (!Enum.TryParse<TenantRole>(request.Role, ignoreCase: true, out var parsedRole))
        {
            return (null, "Invalid role. Allowed values: Owner, Admin, Member, Viewer.");
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        if (await db.MemberEmailExistsAsync(normalizedEmail, ct))
        {
            return (null, $"A member with email '{normalizedEmail}' already exists in this workspace.");
        }

        var now = clock.UtcNow;
        var member = new UserMembership
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            FullName = request.FullName.Trim(),
            Email = normalizedEmail,
            Role = parsedRole,
            Status = "Invited",
            JoinedAtUtc = now
        };

        db.AddMember(member);
        db.AddAuditLog(new AuditLogEntry
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            ActorEmail = tenantContext.ActorEmail ?? "system@ledgerpulse.local",
            ActorRole = tenantContext.ActorRole ?? "System",
            Action = "member.invited",
            ResourceType = "UserMembership",
            ResourceId = member.Id.ToString(),
            Summary = $"Invited {member.FullName} ({member.Email}) with role {member.Role}.",
            CorrelationId = tenantContext.CorrelationId,
            CreatedAtUtc = now
        });

        await db.SaveChangesAsync(ct);

        return (new MemberDto(member.Id, member.FullName, member.Email, member.Role.ToString(), member.Status, member.JoinedAtUtc), null);
    }

    public async Task<(MemberDto? Member, string? Error, bool NotFound)> UpdateMemberRoleAsync(
        Guid id,
        UpdateMemberRoleRequest request,
        CancellationToken ct = default)
    {
        if (!Enum.TryParse<TenantRole>(request.Role, ignoreCase: true, out var parsedRole))
        {
            return (null, "Invalid role. Allowed values: Owner, Admin, Member, Viewer.", false);
        }

        var member = await db.FindMemberByIdAsync(id, ct);
        if (member is null)
        {
            return (null, null, true);
        }

        var previousRole = member.Role;
        member.Role = parsedRole;

        db.AddAuditLog(new AuditLogEntry
        {
            Id = Guid.NewGuid(),
            TenantId = tenantContext.TenantId,
            ActorEmail = tenantContext.ActorEmail ?? "system@ledgerpulse.local",
            ActorRole = tenantContext.ActorRole ?? "System",
            Action = "member.role_updated",
            ResourceType = "UserMembership",
            ResourceId = member.Id.ToString(),
            Summary = $"Updated role for {member.Email} from {previousRole} to {parsedRole}.",
            CorrelationId = tenantContext.CorrelationId,
            CreatedAtUtc = clock.UtcNow
        });

        await db.SaveChangesAsync(ct);

        return (new MemberDto(member.Id, member.FullName, member.Email, member.Role.ToString(), member.Status, member.JoinedAtUtc), null, false);
    }
}
