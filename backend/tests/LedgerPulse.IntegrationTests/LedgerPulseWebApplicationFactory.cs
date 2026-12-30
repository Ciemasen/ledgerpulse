using System.Net.Http.Headers;
using System.Net.Http.Json;
using LedgerPulse.Application.DTOs;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace LedgerPulse.IntegrationTests;

public sealed class LedgerPulseWebApplicationFactory : WebApplicationFactory<Program>
{
    private readonly string _dbPath = Path.Combine(
        Path.GetTempPath(),
        $"ledgerpulse-test-{Guid.NewGuid():N}.db");

    public bool DemoModeEnabled { get; init; } = true;

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureAppConfiguration((_, config) =>
        {
            config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Database:Provider"] = "Sqlite",
                ["ConnectionStrings:DefaultConnection"] = $"Data Source={_dbPath}",
                ["DemoMode:Enabled"] = DemoModeEnabled ? "true" : "false",
                ["Jwt:Issuer"] = "LedgerPulse",
                ["Jwt:Audience"] = "LedgerPulse.Clients",
                ["Jwt:SigningKey"] = "LedgerPulse-Integration-Test-Signing-Key-32BytesMin!"
            });
        });
    }

    public async Task<DemoSessionResponse> AuthenticateClientAsync(
        HttpClient client,
        Guid tenantId,
        string role)
    {
        var response = await client.PostAsJsonAsync(
            "/api/auth/demo-session",
            new DemoSessionRequest(tenantId, role));

        response.EnsureSuccessStatusCode();
        var session = await response.Content.ReadFromJsonAsync<DemoSessionResponse>();
        Assert.NotNull(session);

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", session.Token);
        return session;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            TryDelete(_dbPath);
            TryDelete($"{_dbPath}-shm");
            TryDelete($"{_dbPath}-wal");
        }
    }

    private static void TryDelete(string path)
    {
        try
        {
            if (File.Exists(path))
            {
                File.Delete(path);
            }
        }
        catch (IOException)
        {
            // Ignore transient file locks on Windows during test teardown.
        }
    }
}
