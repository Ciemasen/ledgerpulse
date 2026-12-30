using System.Net;
using System.Net.Http.Json;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;

namespace LedgerPulse.IntegrationTests;

public sealed class TenantIsolationTests
{
    [Fact]
    public async Task TenantAToken_SeesOnlyTenantADataAcrossAllEndpoints()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var clientA = factory.CreateClient();
        using var clientB = factory.CreateClient();

        await factory.AuthenticateClientAsync(clientA, DemoDataSeeder.NorthstarTenantId, "Owner");
        await factory.AuthenticateClientAsync(clientB, DemoDataSeeder.HarborviewTenantId, "Owner");

        var overviewA = await clientA.GetFromJsonAsync<TenantOverviewResponse>("/api/tenants/current");
        var overviewB = await clientB.GetFromJsonAsync<TenantOverviewResponse>("/api/tenants/current");

        Assert.NotNull(overviewA);
        Assert.NotNull(overviewB);
        Assert.Equal("Northstar Logistics", overviewA.Name);
        Assert.Equal(8650, overviewA.Stats.CurrentMonthEvents);
        Assert.Equal(0, overviewA.Stats.ProjectedOverageCents);

        Assert.Equal("Harborview Health", overviewB.Name);
        Assert.Equal(53400, overviewB.Stats.CurrentMonthEvents);
        Assert.Equal(4000, overviewB.Stats.ProjectedOverageCents);

        var usageA = await clientA.GetFromJsonAsync<UsageResponse>("/api/usage?days=14");
        Assert.NotNull(usageA);
        Assert.Equal(8650, usageA.TotalEvents);
        Assert.Equal(14, usageA.DailySeries.Count);
        Assert.All(usageA.RecentEvents, e => Assert.EndsWith("@northstar-logistics.io", e.ActorEmail));

        var invoicesA = await clientA.GetFromJsonAsync<List<InvoiceDto>>("/api/invoices");
        Assert.NotNull(invoicesA);
        Assert.Equal(3, invoicesA.Count);
        Assert.All(invoicesA, i => Assert.StartsWith("INV-NS-", i.InvoiceNumber));

        var membersA = await clientA.GetFromJsonAsync<List<MemberDto>>("/api/members");
        Assert.NotNull(membersA);
        Assert.Equal(4, membersA.Count);
        Assert.All(membersA, m => Assert.EndsWith("@northstar-logistics.io", m.Email));

        var logsA = await clientA.GetFromJsonAsync<List<AuditLogDto>>("/api/audit-logs");
        Assert.NotNull(logsA);
        Assert.Equal(6, logsA.Count);
        Assert.All(logsA, l => Assert.EndsWith("@northstar-logistics.io", l.ActorEmail));
    }

    [Fact]
    public async Task TenantAToken_WithTenantBHeader_Returns403CrossTenantDenied()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var clientA = factory.CreateClient();

        await factory.AuthenticateClientAsync(clientA, DemoDataSeeder.NorthstarTenantId, "Owner");

        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/tenants/current");
        request.Headers.Add("X-Tenant-Id", DemoDataSeeder.HarborviewTenantId.ToString());

        var response = await clientA.SendAsync(request);
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);

        var problem = await response.Content.ReadFromJsonAsync<ProblemDetails>();
        Assert.NotNull(problem);
        Assert.Equal("Cross-tenant access denied", problem.Title);
    }

    [Fact]
    public async Task TenantAToken_CannotPatchTenantBMemberRole_Returns404()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var clientA = factory.CreateClient();
        using var clientB = factory.CreateClient();

        await factory.AuthenticateClientAsync(clientA, DemoDataSeeder.NorthstarTenantId, "Owner");
        await factory.AuthenticateClientAsync(clientB, DemoDataSeeder.HarborviewTenantId, "Owner");

        var tenantBMembers = await clientB.GetFromJsonAsync<List<MemberDto>>("/api/members");
        Assert.NotNull(tenantBMembers);
        var targetMember = tenantBMembers.First(m => m.Role == "Viewer");

        var patchResponse = await clientA.PatchAsJsonAsync(
            $"/api/members/{targetMember.Id}/role",
            new UpdateMemberRoleRequest("Admin"));

        Assert.Equal(HttpStatusCode.NotFound, patchResponse.StatusCode);

        // Verify Tenant B member was not mutated
        var refreshedBMembers = await clientB.GetFromJsonAsync<List<MemberDto>>("/api/members");
        Assert.NotNull(refreshedBMembers);
        Assert.Equal("Viewer", refreshedBMembers.Single(m => m.Id == targetMember.Id).Role);
    }
}
