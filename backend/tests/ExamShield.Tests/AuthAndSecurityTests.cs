using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using ExamShield.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ExamShield.Tests;

public class AuthAndSecurityTests
{
    [Fact]
    public async Task UnauthenticatedRequest_Returns401()
    {
        using var factory = new ExamShieldTestFactory();
        using var client = factory.CreateApiClient();

        var res = await client.GetAsync("/api/my/exams");
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Login_SetsHttpOnlyCookie_AndSupportsRefreshRotationAndReuseRevocation()
    {
        using var factory = new ExamShieldTestFactory();
        using var client = factory.CreateApiClient();

        var loginRes = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email = "ayesha.candidate@examshield.test",
            password = "Demo@123"
        });
        Assert.Equal(HttpStatusCode.OK, loginRes.StatusCode);

        var setCookie = string.Join(";", loginRes.Headers.GetValues("Set-Cookie"));
        Assert.Contains("es_rt=", setCookie);
        Assert.Contains("httponly", setCookie, StringComparison.OrdinalIgnoreCase);

        // Extract initial es_rt cookie value for reuse test later
        var initialCookie = loginRes.Headers.GetValues("Set-Cookie")
            .First(v => v.StartsWith("es_rt=", StringComparison.Ordinal))
            .Split(';')[0];

        // Missing X-CSRF header -> 403
        using var noCsrfClient = factory.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
        {
            HandleCookies = false,
            BaseAddress = new Uri("https://localhost")
        });
        noCsrfClient.DefaultRequestHeaders.Add("Cookie", initialCookie);
        var csrfRes = await noCsrfClient.PostAsync("/api/auth/refresh", null);
        Assert.Equal(HttpStatusCode.Forbidden, csrfRes.StatusCode);

        // Refresh with client (rotates token at T)
        var refreshRes = await client.PostAsync("/api/auth/refresh", null);
        Assert.Equal(HttpStatusCode.OK, refreshRes.StatusCode);

        // Advance past 10s grace window, then reuse the old rotated cookie -> revokes family (401)
        factory.Clock.Advance(TimeSpan.FromSeconds(15));
        using var reuseClient = factory.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
        {
            HandleCookies = false,
            BaseAddress = new Uri("https://localhost")
        });
        reuseClient.DefaultRequestHeaders.Add("X-CSRF", "1");
        reuseClient.DefaultRequestHeaders.Add("Cookie", initialCookie);
        var reuseRes = await reuseClient.PostAsync("/api/auth/refresh", null);
        Assert.Equal(HttpStatusCode.Unauthorized, reuseRes.StatusCode);

        // Because family was revoked on reuse, client's new cookie is also now revoked -> 401
        var afterReuseRes = await client.PostAsync("/api/auth/refresh", null);
        Assert.Equal(HttpStatusCode.Unauthorized, afterReuseRes.StatusCode);
    }

    [Fact]
    public async Task Login_FiveWrongPasswords_LocksOutAccount()
    {
        using var factory = new ExamShieldTestFactory();
        using var client = factory.CreateApiClient();

        for (var i = 0; i < 5; i++)
        {
            var r = await client.PostAsJsonAsync("/api/auth/login", new
            {
                email = "bilal.candidate@examshield.test",
                password = "WrongPassword1!"
            });
            Assert.Equal(HttpStatusCode.Unauthorized, r.StatusCode);
        }

        var sixth = await client.PostAsJsonAsync("/api/auth/login", new
        {
            email = "bilal.candidate@examshield.test",
            password = "WrongPassword1!"
        });
        Assert.Equal(HttpStatusCode.TooManyRequests, sixth.StatusCode);
    }

    [Fact]
    public async Task MustChangePassword_BlocksApiUntilPasswordChanged()
    {
        using var factory = new ExamShieldTestFactory();
        using var adminClient = factory.CreateApiClient();
        await factory.LoginAsAsync(adminClient, "admin@examshield.test");

        var createRes = await adminClient.PostAsJsonAsync("/api/admin/users", new
        {
            fullName = "Temp Candidate",
            email = "temp.cand@examshield.test",
            role = "Candidate",
            temporaryPassword = "TempPassword#2026"
        });
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);

        using var candClient = factory.CreateApiClient();
        await factory.LoginAsAsync(candClient, "temp.cand@examshield.test", "TempPassword#2026");

        // Blocked on regular API
        var blocked = await candClient.GetAsync("/api/my/exams");
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        var err = await blocked.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("PasswordChangeRequired", err.GetProperty("code").GetString());

        // Allowed on change-password
        var changeRes = await candClient.PostAsJsonAsync("/api/auth/change-password", new
        {
            currentPassword = "TempPassword#2026",
            newPassword = "NewStrongPassword#2026"
        });
        Assert.Equal(HttpStatusCode.NoContent, changeRes.StatusCode);

        // Changing password rotates SecurityStamp -> re-authenticate with new password
        await factory.LoginAsAsync(candClient, "temp.cand@examshield.test", "NewStrongPassword#2026");

        // Now allowed on /api/my/exams
        var okRes = await candClient.GetAsync("/api/my/exams");
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
    }

    [Fact]
    public async Task SecurityStampInvalidation_DeactivatedUserJwtRejectedImmediately()
    {
        using var factory = new ExamShieldTestFactory();
        using var adminClient = factory.CreateApiClient();
        using var candClient = factory.CreateApiClient();

        await factory.LoginAsAsync(adminClient, "admin@examshield.test");
        await factory.LoginAsAsync(candClient, "bilal.candidate@examshield.test");

        Guid bilalId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            bilalId = db.Users.First(u => u.Email == "bilal.candidate@examshield.test").Id;
        }

        var deactRes = await adminClient.PostAsync($"/api/admin/users/{bilalId}/deactivate", null);
        Assert.Equal(HttpStatusCode.OK, deactRes.StatusCode);

        // Cached security stamp evicted immediately -> existing JWT rejected
        var checkRes = await candClient.GetAsync("/api/my/exams");
        Assert.Equal(HttpStatusCode.Unauthorized, checkRes.StatusCode);
    }
}
