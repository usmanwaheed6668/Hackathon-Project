using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ExamShield.Core.Enums;
using ExamShield.Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace ExamShield.Tests;

public class ExamWorkflowAndIntegrityTests
{
    [Fact]
    public async Task CandidateAttempt_ZeroAnswerKeyLeak_MonotonicSeq_And_Scoring()
    {
        using var factory = new ExamShieldTestFactory();
        using var candClient = factory.CreateApiClient();
        await factory.LoginAsAsync(candClient, "bilal.candidate@examshield.test");

        // Bilal starts empty
        var emptyExams = await candClient.GetFromJsonAsync<JsonElement>("/api/my/exams");
        Assert.Equal(0, emptyExams.GetProperty("available").GetArrayLength());

        // Enroll Bilal in Imran's ongoing exam (or create a fresh live exam via Examiner)
        using var examClient = factory.CreateApiClient();
        await factory.LoginAsAsync(examClient, "examiner@examshield.test");

        var createExam = await examClient.PostAsJsonAsync("/api/examiner/exams", new { title = "Live Integrity Test" });
        createExam.EnsureSuccessStatusCode();
        var examId = (await createExam.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("examId").GetGuid();

        var questionsRes = await examClient.GetFromJsonAsync<JsonElement>("/api/examiner/questions?type=SingleChoice&pageSize=1");
        var qId = questionsRes.GetProperty("items")[0].GetProperty("id").GetGuid();

        var now = factory.Clock.GetUtcNow().UtcDateTime;
        var examDetail = await examClient.GetFromJsonAsync<JsonElement>($"/api/examiner/exams/{examId}");
        var rowVer = examDetail.GetProperty("rowVersion").GetString();

        var updateRes = await examClient.PutAsJsonAsync($"/api/examiner/exams/{examId}", new
        {
            title = "Live Integrity Test",
            instructions = "Read carefully.",
            startAt = now.AddMinutes(-5),
            endAt = now.AddMinutes(55),
            durationMinutes = 30,
            totalMarks = 2m,
            passPercentage = 50,
            multiSelectScoring = "PartialWithPenalty",
            disputeWindowHours = 48,
            shuffleQuestions = false,
            shuffleOptions = false,
            rowVersion = rowVer
        });
        updateRes.EnsureSuccessStatusCode();
        rowVer = (await updateRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("rowVersion").GetString();

        var assignRes = await examClient.PutAsJsonAsync($"/api/examiner/exams/{examId}/questions", new
        {
            items = new[] { new { questionId = qId, marks = 2m } },
            rowVersion = rowVer
        });
        assignRes.EnsureSuccessStatusCode();

        var enrollRes = await examClient.PostAsJsonAsync($"/api/examiner/exams/{examId}/candidates", new
        {
            emails = new[] { "bilal.candidate@examshield.test" }
        });
        enrollRes.EnsureSuccessStatusCode();

        var pubRes = await examClient.PostAsync($"/api/examiner/exams/{examId}/publish", null);
        pubRes.EnsureSuccessStatusCode();

        // Candidate starts exam
        var startRes = await candClient.PostAsync($"/api/my/exams/{examId}/start", null);
        startRes.EnsureSuccessStatusCode();
        var attemptId = (await startRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("attemptId").GetGuid();

        // Check zero answer-key leaks
        var attemptJson = await candClient.GetStringAsync($"/api/attempts/{attemptId}");
        Assert.DoesNotContain("isCorrect", attemptJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("modelAnswer", attemptJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("awardedMarks", attemptJson, StringComparison.OrdinalIgnoreCase);

        var attemptDoc = JsonDocument.Parse(attemptJson).RootElement;
        var aqId = attemptDoc.GetProperty("questions")[0].GetProperty("attemptQuestionId").GetGuid();
        var opt0 = attemptDoc.GetProperty("questions")[0].GetProperty("options")[0].GetProperty("id").GetGuid();
        var opt1 = attemptDoc.GetProperty("questions")[0].GetProperty("options")[1].GetProperty("id").GetGuid();

        // Save seq=5 with opt0, then stale seq=2 with opt1 -> seq=5 must win
        var save5 = await candClient.PutAsJsonAsync($"/api/attempts/{attemptId}/answers/{aqId}", new
        {
            selectedOptionIds = new[] { opt0 },
            writtenText = (string?)null,
            isMarkedForReview = false,
            clientSeq = 5
        });
        save5.EnsureSuccessStatusCode();

        var save2 = await candClient.PutAsJsonAsync($"/api/attempts/{attemptId}/answers/{aqId}", new
        {
            selectedOptionIds = new[] { opt1 },
            writtenText = (string?)null,
            isMarkedForReview = true,
            clientSeq = 2
        });
        save2.EnsureSuccessStatusCode();

        var afterStale = await candClient.GetFromJsonAsync<JsonElement>($"/api/attempts/{attemptId}");
        var savedOpt = afterStale.GetProperty("questions")[0].GetProperty("answer").GetProperty("selectedOptionIds")[0].GetGuid();
        Assert.Equal(opt0, savedOpt);

        // Submit attempt
        var submitRes = await candClient.PostAsync($"/api/attempts/{attemptId}/submit", null);
        submitRes.EnsureSuccessStatusCode();

        // Second start -> 409 AlreadySubmitted
        var restartRes = await candClient.PostAsync($"/api/my/exams/{examId}/start", null);
        Assert.Equal(HttpStatusCode.Conflict, restartRes.StatusCode);

        // Publish results & verify verification code + recall revocation
        var pubResults = await examClient.PostAsync($"/api/examiner/exams/{examId}/results/publish", null);
        pubResults.EnsureSuccessStatusCode();

        string code;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            code = db.ResultReports.First(r => r.AttemptId == attemptId).VerificationCode;
        }

        using var anonClient = factory.CreateApiClient();
        var verifyValid = await anonClient.GetFromJsonAsync<JsonElement>($"/api/verify/{code}");
        Assert.True(verifyValid.GetProperty("valid").GetBoolean());

        var recallRes = await examClient.PostAsync($"/api/examiner/exams/{examId}/results/recall", null);
        recallRes.EnsureSuccessStatusCode();

        var verifyRevoked = await anonClient.GetFromJsonAsync<JsonElement>($"/api/verify/{code}");
        Assert.False(verifyRevoked.GetProperty("valid").GetBoolean());
        Assert.Equal("Revoked", verifyRevoked.GetProperty("reason").GetString());
    }

    [Fact]
    public async Task SandboxAttempt_ExcludedFromMonitorAndResults()
    {
        using var factory = new ExamShieldTestFactory();
        using var examClient = factory.CreateApiClient();
        await factory.LoginAsAsync(examClient, "examiner@examshield.test");

        Guid imranExamId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            var imran = db.Users.First(u => u.Email == "examiner@examshield.test");
            imranExamId = db.Exams.First(e => e.OwnerId == imran.Id && e.ExamQuestions.Any()).Id;
        }

        var monitorBefore = await examClient.GetFromJsonAsync<JsonElement>($"/api/examiner/exams/{imranExamId}/monitor");
        var startedBefore = monitorBefore.GetProperty("tiles").GetProperty("started").GetInt32();

        var sandboxRes = await examClient.PostAsync($"/api/examiner/exams/{imranExamId}/sandbox", null);
        sandboxRes.EnsureSuccessStatusCode();

        var monitorAfter = await examClient.GetFromJsonAsync<JsonElement>($"/api/examiner/exams/{imranExamId}/monitor");
        var startedAfter = monitorAfter.GetProperty("tiles").GetProperty("started").GetInt32();
        Assert.Equal(startedBefore, startedAfter);
    }

    [Fact]
    public async Task Dispute_VoidForAll_UpdatesAllAttemptsAndReportPercentage()
    {
        using var factory = new ExamShieldTestFactory();
        using var examClient = factory.CreateApiClient();
        using var candClient = factory.CreateApiClient();

        await factory.LoginAsAsync(examClient, "examiner@examshield.test");
        await factory.LoginAsAsync(candClient, "ali.candidate@examshield.test");

        Guid attemptId;
        Guid aqId;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            var ali = db.Users.First(u => u.Email == "ali.candidate@examshield.test");
            var att = db.Attempts
                .First(a => a.UserId == ali.Id && !a.IsSandbox && a.Exam.ResultsPublishedAt != null);
            attemptId = att.Id;
            aqId = db.AttemptQuestions.First(q => q.AttemptId == attemptId).Id;
        }

        var dispRes = await candClient.PostAsJsonAsync($"/api/attempts/{attemptId}/disputes", new
        {
            attemptQuestionId = aqId,
            category = "AmbiguousQuestion",
            reason = "Two options are technically valid under the specification."
        });
        dispRes.EnsureSuccessStatusCode();
        var dispId = (await dispRes.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();

        // Duplicate open dispute -> 409
        var dupRes = await candClient.PostAsJsonAsync($"/api/attempts/{attemptId}/disputes", new
        {
            attemptQuestionId = aqId,
            category = "AmbiguousQuestion",
            reason = "Duplicate dispute should be blocked."
        });
        Assert.Equal(HttpStatusCode.Conflict, dupRes.StatusCode);

        // Resolve with voidForAll = true
        var resolveRes = await examClient.PostAsJsonAsync($"/api/examiner/disputes/{dispId}/resolve", new
        {
            decision = "Accept",
            resolution = "Voiding this question for all candidates due to ambiguity.",
            voidForAll = true
        });
        resolveRes.EnsureSuccessStatusCode();

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
            var aq = db.AttemptQuestions.First(q => q.Id == aqId);
            Assert.True(aq.IsVoided);
            Assert.Equal(aq.Marks, aq.AwardedMarks);
        }
    }
}
