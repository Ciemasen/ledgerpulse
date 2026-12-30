using LedgerPulse.Domain.Enums;

namespace LedgerPulse.Application.Abstractions;

public sealed record TokenResult(string Token, DateTimeOffset ExpiresAtUtc);

public interface ITokenService
{
    TokenResult CreateToken(Guid userId, string email, string fullName, TenantRole role, Guid tenantId);
}
