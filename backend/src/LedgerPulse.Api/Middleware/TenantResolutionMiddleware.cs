using LedgerPulse.Application.Abstractions;
using Microsoft.AspNetCore.Mvc;

namespace LedgerPulse.Api.Middleware;

public sealed class TenantResolutionMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, ITenantContext tenantContext)
    {
        if (context.User.Identity?.IsAuthenticated == true)
        {
            var tenantClaim = context.User.FindFirst("tenant_id")?.Value;
            if (!Guid.TryParse(tenantClaim, out var claimTenantId))
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(new ProblemDetails
                {
                    Status = StatusCodes.Status401Unauthorized,
                    Title = "Invalid tenant claim",
                    Detail = "Authenticated token does not contain a valid tenant_id claim."
                });
                return;
            }

            if (context.Request.Headers.TryGetValue("X-Tenant-Id", out var headerValues))
            {
                var rawHeader = headerValues.ToString().Trim();
                if (!string.IsNullOrEmpty(rawHeader) &&
                    (!Guid.TryParse(rawHeader, out var headerTenantId) || headerTenantId != claimTenantId))
                {
                    context.Response.StatusCode = StatusCodes.Status403Forbidden;
                    context.Response.ContentType = "application/problem+json";
                    await context.Response.WriteAsJsonAsync(new ProblemDetails
                    {
                        Status = StatusCodes.Status403Forbidden,
                        Title = "Cross-tenant access denied",
                        Detail = "Requested tenant header does not match authenticated workspace claim.",
                        Type = "https://ledgerpulse.dev/errors/cross-tenant-denied",
                        Instance = context.Request.Path
                    });
                    return;
                }
            }

            var actorEmail = context.User.FindFirst("email")?.Value;
            var actorRole = context.User.FindFirst("role")?.Value;
            var correlationId = context.Request.Headers.TryGetValue("X-Correlation-Id", out var corr) &&
                                !string.IsNullOrWhiteSpace(corr.ToString())
                ? corr.ToString().Trim()
                : context.TraceIdentifier;

            tenantContext.SetContext(claimTenantId, actorEmail, actorRole, correlationId);
        }

        await next(context);
    }
}
