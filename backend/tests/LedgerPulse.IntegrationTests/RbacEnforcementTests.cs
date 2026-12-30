using System.Net;
using System.Net.Http.Json;
using LedgerPulse.Application.DTOs;
using LedgerPulse.Infrastructure.Persistence;

namespace LedgerPulse.IntegrationTests;

public sealed class RbacEnforcementTests
{
    [Fact]
    public async Task Viewer_Gets403_OnWriteEndpoints()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var client = factory.CreateClient();

        await factory.AuthenticateClientAsync(client, DemoDataSeeder.NorthstarTenantId, "Viewer");

        var usageResponse = await client.PostAsJsonAsync(
            "/api/usage",
            new RecordUsageRequest("shipment.tracked", 50, "test"));
        Assert.Equal(HttpStatusCode.Forbidden, usageResponse.StatusCode);

        var memberResponse = await client.PostAsJsonAsync(
            "/api/members",
            new InviteMemberRequest("Blocked User", "blocked@northstar-logistics.io", "Viewer"));
        Assert.Equal(HttpStatusCode.Forbidden, memberResponse.StatusCode);
    }

    [Fact]
    public async Task Member_CanRecordUsage_ButGets403OnInviteMember()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var client = factory.CreateClient();

        await factory.AuthenticateClientAsync(client, DemoDataSeeder.NorthstarTenantId, "Member");

        var usageResponse = await client.PostAsJsonAsync(
            "/api/usage",
            new RecordUsageRequest("shipment.tracked", 125, "corr-test"));
        Assert.Equal(HttpStatusCode.Created, usageResponse.StatusCode);

        var created = await usageResponse.Content.ReadFromJsonAsync<UsageEventDto>();
        Assert.NotNull(created);
        Assert.Equal(125, created.Quantity);

        var memberResponse = await client.PostAsJsonAsync(
            "/api/members",
            new InviteMemberRequest("Blocked User", "blocked@northstar-logistics.io", "Viewer"));
        Assert.Equal(HttpStatusCode.Forbidden, memberResponse.StatusCode);
    }

    [Fact]
    public async Task Admin_CanInviteMember_AndUpdateRole()
    {
        using var factory = new LedgerPulseWebApplicationFactory();
        using var client = factory.CreateClient();

        await factory.AuthenticateClientAsync(client, DemoDataSeeder.NorthstarTenantId, "Admin");

        var inviteResponse = await client.PostAsJsonAsync(
            "/api/members",
            new InviteMemberRequest("Jordan Blake", "jordan.blake@northstar-logistics.io", "Viewer"));
        Assert.Equal(HttpStatusCode.Created, inviteResponse.StatusCode);

        var invited = await inviteResponse.Content.ReadFromJsonAsync<MemberDto>();
        Assert.NotNull(invited);
        Assert.Equal("Viewer", invited.Role);

        var patchResponse = await client.PatchAsJsonAsync(
            $"/api/members/{invited.Id}/role",
            new UpdateMemberRoleRequest("Member"));
        Assert.Equal(HttpStatusCode.OK, patchResponse.StatusCode);

        var updated = await patchResponse.Content.ReadFromJsonAsync<MemberDto>();
        Assert.NotNull(updated);
        Assert.Equal("Member", updated.Role);
    }
}
