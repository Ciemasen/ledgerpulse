using System.Net;
using System.Net.Http.Json;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Infrastructure.Persistence;

namespace LedgerPulse.IntegrationTests;

public sealed class WebhookIdempotencyTests
{
    [Fact]
    public async Task BillingWebhook_FirstCallReturns201_ReplayReturns200WithoutDuplicateAuditLog()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var client = factory.CreateClient();

        await factory.AuthenticateClientAsync(client, DemoDataSeeder.NorthstarTenantId, "Admin");

        var payload = new BillingWebhookRequest(
            EventType: "invoice.payment_succeeded",
            InvoiceNumber: "INV-NS-2026-12",
            PayloadNote: "ACH settlement confirmed");

        using var firstReq = new HttpRequestMessage(HttpMethod.Post, "/api/webhooks/billing")
        {
            Content = JsonContent.Create(payload)
        };
        firstReq.Headers.Add("Idempotency-Key", "evt_123");

        var firstRes = await client.SendAsync(firstReq);
        Assert.Equal(HttpStatusCode.Created, firstRes.StatusCode);
        var firstBody = await firstRes.Content.ReadFromJsonAsync<BillingWebhookResponse>();
        Assert.NotNull(firstBody);
        Assert.False(firstBody.Deduplicated);
        Assert.Equal("evt_123", firstBody.IdempotencyKey);

        using var secondReq = new HttpRequestMessage(HttpMethod.Post, "/api/webhooks/billing")
        {
            Content = JsonContent.Create(payload)
        };
        secondReq.Headers.Add("Idempotency-Key", "evt_123");

        var secondRes = await client.SendAsync(secondReq);
        Assert.Equal(HttpStatusCode.OK, secondRes.StatusCode);
        var secondBody = await secondRes.Content.ReadFromJsonAsync<BillingWebhookResponse>();
        Assert.NotNull(secondBody);
        Assert.True(secondBody.Deduplicated);
        Assert.Equal(firstBody.Id, secondBody.Id);

        var logs = await client.GetFromJsonAsync<List<AuditLogDto>>(
            "/api/audit-logs?action=webhook.billing_processed&search=evt_123");
        Assert.NotNull(logs);
        Assert.Single(logs);
    }

    [Fact]
    public async Task BillingWebhook_MissingIdempotencyKey_Returns400()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var client = factory.CreateClient();

        await factory.AuthenticateClientAsync(client, DemoDataSeeder.NorthstarTenantId, "Admin");

        var response = await client.PostAsJsonAsync(
            "/api/webhooks/billing",
            new BillingWebhookRequest("invoice.payment_succeeded", "INV-NS-2026-12", null));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
