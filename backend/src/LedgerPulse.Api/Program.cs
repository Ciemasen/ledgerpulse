using System.Text;
using System.Threading.RateLimiting;
using LedgerPulse.Api.Middleware;
using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Application.Services;
using LedgerPulse.Infrastructure;
using LedgerPulse.Infrastructure.Auth;
using LedgerPulse.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer();

builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((options, jwtOpts) =>
    {
        var cfg = jwtOpts.Value;
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = cfg.Issuer,
            ValidAudience = cfg.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(cfg.SigningKey)),
            RoleClaimType = "role",
            NameClaimType = "name",
            ClockSkew = TimeSpan.FromSeconds(30)
        };
    });

builder.Services.AddAuthorizationBuilder()
    .AddPolicy("MemberWrite", policy => policy.RequireRole("Owner", "Admin", "Member"))
    .AddPolicy("AdminWrite", policy => policy.RequireRole("Owner", "Admin"));

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:4200"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod();
    });
});

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("api", httpContext =>
    {
        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(
            partitionKey: ip,
            factory: _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 200,
                Window = TimeSpan.FromMinutes(1),
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = 0
            });
    });
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var clock = scope.ServiceProvider.GetRequiredService<IClock>();
    await db.Database.EnsureCreatedAsync();
    await DemoDataSeeder.SeedAsync(db, clock);
}

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseCors("Frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseMiddleware<TenantResolutionMiddleware>();
app.UseAuthorization();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

// Health probes
app.MapGet("/health/live", (IClock clock) =>
    Results.Ok(new
    {
        status = "Healthy",
        timestampUtc = clock.UtcNow
    }))
    .WithTags("Health")
    .AllowAnonymous();

app.MapGet("/health/ready", async (IAppDbContext db, IConfiguration config, IClock clock, CancellationToken ct) =>
{
    var provider = config["Database:Provider"] ?? "Sqlite";
    var canConnect = await db.CanConnectAsync(ct);
    var payload = new
    {
        status = canConnect ? "Healthy" : "Unhealthy",
        database = canConnect ? "Connected" : "Disconnected",
        provider,
        timestampUtc = clock.UtcNow
    };
    return canConnect ? Results.Ok(payload) : Results.Json(payload, statusCode: StatusCodes.Status503ServiceUnavailable);
})
    .WithTags("Health")
    .AllowAnonymous();

var api = app.MapGroup("/api").RequireRateLimiting("api");

// Demo Auth endpoints (gated behind DemoMode:Enabled)
api.MapGet("/auth/demo-tenants", async (AuthService authService, IConfiguration config, CancellationToken ct) =>
{
    if (!config.GetValue<bool>("DemoMode:Enabled"))
    {
        return Results.NotFound(new ProblemDetails
        {
            Status = StatusCodes.Status404NotFound,
            Title = "Demo mode disabled",
            Detail = "Demo workspace switching is disabled in this environment."
        });
    }

    var response = await authService.GetDemoTenantsAsync(ct);
    return Results.Ok(response);
})
    .WithTags("Auth")
    .AllowAnonymous();

api.MapPost("/auth/demo-session", async (
    HttpRequest httpRequest,
    AuthService authService,
    IConfiguration config,
    CancellationToken ct) =>
{
    if (!config.GetValue<bool>("DemoMode:Enabled"))
    {
        return Results.NotFound(new ProblemDetails
        {
            Status = StatusCodes.Status404NotFound,
            Title = "Demo mode disabled",
            Detail = "Demo session issuance is disabled in this environment."
        });
    }

    DemoSessionRequest? request;
    try
    {
        request = await httpRequest.ReadFromJsonAsync<DemoSessionRequest>(ct);
    }
    catch (System.Text.Json.JsonException)
    {
        request = null;
    }

    if (request is null)
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Invalid demo session request",
            Detail = "Request body must be valid JSON with tenantId and role."
        });
    }

    var session = await authService.CreateDemoSessionAsync(request, ct);
    if (session is null)
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Invalid demo session request",
            Detail = "Verify that tenantId exists and role is one of Owner, Admin, Member, or Viewer."
        });
    }

    return Results.Ok(session);
})
    .WithTags("Auth")
    .AllowAnonymous();

// Tenant overview
api.MapGet("/tenants/current", async (TenantService tenantService, CancellationToken ct) =>
{
    var overview = await tenantService.GetCurrentTenantOverviewAsync(ct);
    return overview is null ? Results.NotFound() : Results.Ok(overview);
})
    .WithTags("Tenants")
    .RequireAuthorization();

// Usage metering
api.MapGet("/usage", async (int? days, UsageService usageService, CancellationToken ct) =>
{
    var usage = await usageService.GetUsageAsync(days ?? 14, ct);
    return usage is null ? Results.NotFound() : Results.Ok(usage);
})
    .WithTags("Usage")
    .RequireAuthorization();

api.MapPost("/usage", async (RecordUsageRequest request, UsageService usageService, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.EventType))
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation failed",
            Detail = "eventType is required."
        });
    }

    if (request.Quantity <= 0 || request.Quantity > 1_000_000)
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation failed",
            Detail = "quantity must be between 1 and 1,000,000."
        });
    }

    var created = await usageService.RecordUsageAsync(request, ct);
    return Results.Created($"/api/usage/{created.Id}", created);
})
    .WithTags("Usage")
    .RequireAuthorization("MemberWrite");

// Invoices
api.MapGet("/invoices", async (InvoiceService invoiceService, CancellationToken ct) =>
{
    var invoices = await invoiceService.GetInvoicesAsync(ct);
    return Results.Ok(invoices);
})
    .WithTags("Invoices")
    .RequireAuthorization();

// Members
api.MapGet("/members", async (MemberService memberService, CancellationToken ct) =>
{
    var members = await memberService.GetMembersAsync(ct);
    return Results.Ok(members);
})
    .WithTags("Members")
    .RequireAuthorization();

api.MapPost("/members", async (InviteMemberRequest request, MemberService memberService, CancellationToken ct) =>
{
    if (string.IsNullOrWhiteSpace(request.FullName) ||
        string.IsNullOrWhiteSpace(request.Email) ||
        !request.Email.Contains('@'))
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation failed",
            Detail = "A valid fullName and email address are required."
        });
    }

    var (member, error) = await memberService.InviteMemberAsync(request, ct);
    if (error is not null)
    {
        var status = error.Contains("already exists", StringComparison.OrdinalIgnoreCase)
            ? StatusCodes.Status409Conflict
            : StatusCodes.Status400BadRequest;

        return Results.Json(new ProblemDetails
        {
            Status = status,
            Title = status == StatusCodes.Status409Conflict ? "Member already exists" : "Validation failed",
            Detail = error
        }, statusCode: status);
    }

    return Results.Created($"/api/members/{member!.Id}", member);
})
    .WithTags("Members")
    .RequireAuthorization("AdminWrite");

api.MapPatch("/members/{id:guid}/role", async (
    Guid id,
    UpdateMemberRoleRequest request,
    MemberService memberService,
    CancellationToken ct) =>
{
    var (member, error, notFound) = await memberService.UpdateMemberRoleAsync(id, request, ct);
    if (notFound)
    {
        return Results.NotFound(new ProblemDetails
        {
            Status = StatusCodes.Status404NotFound,
            Title = "Member not found",
            Detail = "The specified member does not exist in the authenticated workspace."
        });
    }

    if (error is not null)
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation failed",
            Detail = error
        });
    }

    return Results.Ok(member);
})
    .WithTags("Members")
    .RequireAuthorization("AdminWrite");

// Audit logs
api.MapGet("/audit-logs", async (
    string? action,
    string? search,
    int? limit,
    AuditLogService auditLogService,
    CancellationToken ct) =>
{
    var logs = await auditLogService.GetAuditLogsAsync(action, search, limit ?? 50, ct);
    return Results.Ok(logs);
})
    .WithTags("AuditLogs")
    .RequireAuthorization();

// Idempotent billing webhooks
api.MapPost("/webhooks/billing", async (
    HttpRequest httpRequest,
    BillingWebhookRequest request,
    WebhookService webhookService,
    CancellationToken ct) =>
{
    if (!httpRequest.Headers.TryGetValue("Idempotency-Key", out var keyValues) ||
        string.IsNullOrWhiteSpace(keyValues.ToString()))
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Missing Idempotency-Key header",
            Detail = "The Idempotency-Key header is required for billing webhook delivery."
        });
    }

    if (string.IsNullOrWhiteSpace(request.EventType))
    {
        return Results.BadRequest(new ProblemDetails
        {
            Status = StatusCodes.Status400BadRequest,
            Title = "Validation failed",
            Detail = "eventType is required."
        });
    }

    var result = await webhookService.ProcessBillingWebhookAsync(keyValues.ToString(), request, ct);
    return result.Deduplicated
        ? Results.Ok(result)
        : Results.Created($"/api/webhooks/billing/{result.Id}", result);
})
    .WithTags("Webhooks")
    .RequireAuthorization("AdminWrite");

app.Run();

public partial class Program;
