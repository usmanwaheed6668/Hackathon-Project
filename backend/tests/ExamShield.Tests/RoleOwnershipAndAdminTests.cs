using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ExamShield.Core.Enums;
using ExamShield.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ExamShield.Tests;

public class RoleOwnershipAndAdminTests
{
    [Fact]
    public async Task RoleMatrix_EnforcesStrictBoundaries()
    {
        using var factory = new ExamShieldTestFactory();
        using var candClient = factory.CreateApiClient();
        using var examClient = factory.CreateApiClient();
        using var adminClient = factory.CreateApiClient();

        await factory.LoginAsAsync(candClient, "ayesha.candidate@examshield.test");
        await factory.LoginAsAsync(examClient, "examiner@examshield.test");
        await factory.LoginAsAsync(adminClient, "admin@examshield.test");

        Assert.Equal(HttpStatusCode.Forbidden, (await candClient.GetAsync("/api/admin/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await candClient.GetAsync("/api/examiner/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await examClient.GetAsync("/api/admin/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.GetAsync("/api/examiner/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.GetAsync("/api/my/exams")).StatusCode);
    }

    [Fact]
    public async Task ExaminerOwnership_CannotAccessAnotherExaminersExam()
    {
        using var factory = new ExamShieldTestFactory();
        using var noorClient = factory.CreateApiClient();
        await factory.LoginAsAsync(noorClient, "noor.examiner@examshield.test");

        Guid imranExamId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            var imran = db.Users.First(u => u.Email == "examiner@examshield.test");
            imranExamId = db.Exams.First(e => e.OwnerId == imran.Id).Id;
        }

        Assert.Equal(HttpStatusCode.NotFound, (await noorClient.GetAsync($"/api/examiner/exams/{imranExamId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await noorClient.GetAsync($"/api/examiner/exams/{imranExamId}/monitor")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await noorClient.GetAsync($"/api/examiner/exams/{imranExamId}/grading")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await noorClient.GetAsync($"/api/examiner/exams/{imranExamId}/results/summary")).StatusCode);
    }

    [Fact]
    public async Task AdminGuards_SelfDeactivate_LastAdmin_And_CsvFormulaEscaping()
    {
        using var factory = new ExamShieldTestFactory();
        using var adminClient = factory.CreateApiClient();
        await factory.LoginAsAsync(adminClient, "admin@examshield.test");

        Guid adminId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            adminId = db.Users.First(u => u.Email == "admin@examshield.test").Id;
        }

        // Cannot deactivate self
        var selfDeact = await adminClient.PostAsync($"/api/admin/users/{adminId}/deactivate", null);
        Assert.Equal(HttpStatusCode.Conflict, selfDeact.StatusCode);

        // Create user with formula-injection name and export CSV
        var createRes = await adminClient.PostAsJsonAsync("/api/admin/users", new
        {
            fullName = "=CMD|'/C calc'!A0",
            email = "formula.user@examshield.test",
            role = "Candidate",
            temporaryPassword = "TempPassword#2026"
        });
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);

        var csvRes = await adminClient.GetAsync("/api/admin/users/export");
        Assert.Equal(HttpStatusCode.OK, csvRes.StatusCode);
        var csv = await csvRes.Content.ReadAsStringAsync();
        Assert.Contains("'=CMD", csv);
    }
}
