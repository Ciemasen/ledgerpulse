using LedgerPulse.Application.Abstractions;
using LedgerPulse.Application.Services;
using LedgerPulse.Infrastructure.Auth;
using LedgerPulse.Infrastructure.Persistence;
using LedgerPulse.Infrastructure.Tenancy;
using LedgerPulse.Infrastructure.Time;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace LedgerPulse.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddOptions<JwtOptions>()
            .Configure<IConfiguration>((opts, config) =>
            {
                var section = config.GetSection(JwtOptions.SectionName);
                if (!string.IsNullOrWhiteSpace(section["Issuer"]))
                    opts.Issuer = section["Issuer"]!;
                if (!string.IsNullOrWhiteSpace(section["Audience"]))
                    opts.Audience = section["Audience"]!;
                if (!string.IsNullOrWhiteSpace(section["SigningKey"]))
                    opts.SigningKey = section["SigningKey"]!;
                if (int.TryParse(section["TokenLifetimeMinutes"], out var mins) && mins > 0)
                    opts.TokenLifetimeMinutes = mins;
            });

        services.AddSingleton<IClock, SystemClock>();
        services.AddScoped<ITenantContext, TenantContext>();
        services.AddSingleton<ITokenService, JwtTokenService>();

        services.AddDbContext<AppDbContext>((sp, options) =>
        {
            var config = sp.GetRequiredService<IConfiguration>();
            var provider = config["Database:Provider"] ?? "Sqlite";
            var connectionString = config.GetConnectionString("DefaultConnection")
                ?? "Data Source=ledgerpulse.db";

            if (string.Equals(provider, "Postgres", StringComparison.OrdinalIgnoreCase))
            {
                options.UseNpgsql(connectionString);
            }
            else
            {
                options.UseSqlite(connectionString);
            }
        });

        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());

        services.AddScoped<AuthService>();
        services.AddScoped<TenantService>();
        services.AddScoped<UsageService>();
        services.AddScoped<InvoiceService>();
        services.AddScoped<MemberService>();
        services.AddScoped<AuditLogService>();
        services.AddScoped<WebhookService>();

        return services;
    }
}
