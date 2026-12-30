using System.Net;
using System.Text.Json;

namespace LedgerPulse.IntegrationTests;

public sealed class HealthAndSecurityTests
{
    [Fact]
    public async Task HealthProbes_ReturnOkWithExpectedPayloadAndSecurityHeaders()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var client = factory.CreateClient();

        var liveResponse = await client.GetAsync("/health/live");
        Assert.Equal(HttpStatusCode.OK, liveResponse.StatusCode);
        Assert.Equal("nosniff", liveResponse.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", liveResponse.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", liveResponse.Headers.GetValues("Referrer-Policy").Single());

        using var liveDoc = JsonDocument.Parse(await liveResponse.Content.ReadAsStringAsync());
        Assert.Equal("Healthy", liveDoc.RootElement.GetProperty("status").GetString());

        var readyResponse = await client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.OK, readyResponse.StatusCode);
        using var readyDoc = JsonDocument.Parse(await readyResponse.Content.ReadAsStringAsync());
        Assert.Equal("Healthy", readyDoc.RootElement.GetProperty("status").GetString());
        Assert.Equal("Connected", readyDoc.RootElement.GetProperty("database").GetString());
        Assert.Equal("Sqlite", readyDoc.RootElement.GetProperty("provider").GetString());
    }

    [Fact]
    public async Task DemoEndpoints_ReturnNotFound_WhenDemoModeDisabled()
    {
        using var factory = new LedgerPulseWebApplicationFactory { DemoModeEnabled = false };
        using var client = factory.CreateClient();

        var tenantsResponse = await client.GetAsync("/api/auth/demo-tenants");
        Assert.Equal(HttpStatusCode.NotFound, tenantsResponse.StatusCode);

        var sessionResponse = await client.PostAsync("/api/auth/demo-session", null);
        Assert.Equal(HttpStatusCode.NotFound, sessionResponse.StatusCode);
    }
}
