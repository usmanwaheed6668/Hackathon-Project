using ExamShield.Core.Enums;
using ExamShield.Core.Exceptions;
using ExamShield.Core.Interfaces;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api")]
public sealed class ReportsController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IPdfReportService _pdf;

    public ReportsController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        IPdfReportService pdf)
    {
        _db = db;
        _currentUser = currentUser;
        _pdf = pdf;
    }

    [Authorize(Roles = "Candidate,Examiner,Admin")]
    [HttpGet("reports/attempts/{attemptId:guid}/pdf")]
    public async Task<IActionResult> DownloadCandidateReportPdf(Guid attemptId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var role = _currentUser.Role;

        var attempt = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.Id == attemptId && !a.IsSandbox && a.Exam.ResultsPublishedAt != null)
            .Include(a => a.User)
            .Include(a => a.Exam)
                .ThenInclude(e => e.Owner)
            .Include(a => a.AttemptQuestions)
            .Include(a => a.ResultReports)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Report not found.");

        if (role == Role.Candidate && attempt.UserId != userId)
        {
            throw new NotFoundAppException("Report not found.");
        }
        if (role == Role.Examiner && attempt.Exam.OwnerId != userId)
        {
            throw new NotFoundAppException("Report not found.");
        }

        var report = attempt.ResultReports.FirstOrDefault(r => r.RevokedAt == null)
            ?? throw new NotFoundAppException("Report not found.");

        var pct = ExamLifecycleService.ComputeRoundedPercentage(attempt.TotalScore, attempt.Exam.TotalMarks);
        var passed = ExamLifecycleService.IsPassed(attempt.TotalScore, attempt.Exam.TotalMarks, attempt.Exam.PassPercentage);
        var verifyUrl = $"{Request.Scheme}://{Request.Host}/verify/{report.VerificationCode}";

        var questions = attempt.AttemptQuestions
            .OrderBy(q => q.Order)
            .Select(q => (q.Order, q.Text, q.Marks, q.AwardedMarks ?? 0m, q.IsVoided))
            .ToList();

        var bytes = _pdf.GenerateCandidateReportPdf(
            attempt.User.FullName,
            attempt.Exam.Title,
            attempt.Exam.Owner.FullName,
            attempt.SubmittedAt ?? attempt.Deadline,
            attempt.TotalScore,
            attempt.Exam.TotalMarks,
            pct,
            passed,
            report.VerificationCode,
            verifyUrl,
            questions);

        return File(bytes, "application/pdf", $"result-{report.VerificationCode}.pdf");
    }

    [AllowAnonymous]
    [EnableRateLimiting("verify")]
    [HttpGet("verify/{code}")]
    public async Task<IActionResult> VerifyCode(string code, CancellationToken ct)
    {
        var clean = code.Trim().ToUpperInvariant();
        var report = await _db.ResultReports
            .AsNoTracking()
            .Include(r => r.Attempt)
                .ThenInclude(a => a.User)
            .Include(r => r.Attempt)
                .ThenInclude(a => a.Exam)
            .OrderByDescending(r => r.IssuedAt)
            .FirstOrDefaultAsync(r => r.VerificationCode == clean, ct);

        if (report is null)
        {
            return Ok(new { valid = false, reason = "NotFound" });
        }

        if (report.RevokedAt.HasValue)
        {
            return Ok(new
            {
                valid = false,
                reason = "Revoked",
                revokedAt = report.RevokedAt,
                revokedReason = report.RevokedReason
            });
        }

        var passed = ExamLifecycleService.IsPassed(
            report.Attempt.TotalScore,
            report.Attempt.Exam.TotalMarks,
            report.Attempt.Exam.PassPercentage);

        return Ok(new
        {
            valid = true,
            verificationCode = report.VerificationCode,
            candidateName = report.Attempt.User.FullName,
            examTitle = report.Attempt.Exam.Title,
            score = report.Attempt.TotalScore,
            totalMarks = report.Attempt.Exam.TotalMarks,
            percentage = report.Percentage,
            passed,
            issuedAt = report.IssuedAt
        });
    }
}
