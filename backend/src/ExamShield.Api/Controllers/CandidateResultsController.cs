using ExamShield.Api.DTOs;
using ExamShield.Core.Entities;
using ExamShield.Core.Enums;
using ExamShield.Core.Exceptions;
using ExamShield.Core.Interfaces;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api")]
[Authorize(Roles = "Candidate")]
public sealed class CandidateResultsController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;

    public CandidateResultsController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
    }

    [HttpGet("my/results")]
    public async Task<IActionResult> GetMyResults(CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var attempts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.UserId == userId &&
                        !a.IsSandbox &&
                        a.Status != AttemptStatus.InProgress &&
                        a.Exam.ResultsPublishedAt != null)
            .Include(a => a.Exam)
            .OrderByDescending(a => a.SubmittedAt)
            .ToListAsync(ct);

        var items = attempts.Select(a =>
        {
            var pct = ExamLifecycleService.ComputeRoundedPercentage(a.TotalScore, a.Exam.TotalMarks);
            var passed = ExamLifecycleService.IsPassed(a.TotalScore, a.Exam.TotalMarks, a.Exam.PassPercentage);
            return new
            {
                attemptId = a.Id,
                examTitle = a.Exam.Title,
                submittedAt = a.SubmittedAt,
                score = a.TotalScore,
                totalMarks = a.Exam.TotalMarks,
                percentage = pct,
                passed
            };
        }).ToList();

        return Ok(items);
    }

    [HttpGet("my/results/{attemptId:guid}")]
    public async Task<IActionResult> GetResultDetail(Guid attemptId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var attempt = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.Id == attemptId &&
                        a.UserId == userId &&
                        !a.IsSandbox &&
                        a.Status != AttemptStatus.InProgress &&
                        a.Exam.ResultsPublishedAt != null)
            .Include(a => a.Exam)
                .ThenInclude(e => e.Owner)
            .Include(a => a.AttemptQuestions)
                .ThenInclude(aq => aq.Options)
            .Include(a => a.AttemptQuestions)
                .ThenInclude(aq => aq.Answer!)
                    .ThenInclude(ans => ans.Selections)
            .Include(a => a.Disputes)
            .Include(a => a.ResultReports)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Result not found or not yet published.");

        var pct = ExamLifecycleService.ComputeRoundedPercentage(attempt.TotalScore, attempt.Exam.TotalMarks);
        var passed = ExamLifecycleService.IsPassed(attempt.TotalScore, attempt.Exam.TotalMarks, attempt.Exam.PassPercentage);
        var disputeWindowEndsAt = attempt.Exam.ResultsPublishedAt!.Value.AddHours(attempt.Exam.DisputeWindowHours);

        var breakdown = attempt.AttemptQuestions
            .OrderBy(q => q.Order)
            .Select(q =>
            {
                var selectedIds = q.Answer?.Selections.Select(s => s.AttemptOptionId).ToHashSet() ?? new HashSet<Guid>();
                return new
                {
                    attemptQuestionId = q.Id,
                    order = q.Order,
                    type = q.Type.ToString(),
                    text = q.Text,
                    marks = q.Marks,
                    awardedMarks = q.AwardedMarks ?? 0m,
                    feedback = q.Feedback,
                    isVoided = q.IsVoided,
                    modelAnswer = q.ModelAnswer,
                    writtenText = q.Answer?.WrittenText,
                    options = q.Options.OrderBy(o => o.Order).Select(o => new
                    {
                        id = o.Id,
                        text = o.Text,
                        isCorrect = o.IsCorrect,
                        selected = selectedIds.Contains(o.Id)
                    })
                };
            })
            .ToList();

        var disputes = attempt.Disputes
            .OrderByDescending(d => d.CreatedAt)
            .Select(d => new
            {
                id = d.Id,
                attemptQuestionId = d.AttemptQuestionId,
                category = d.Category.ToString(),
                status = d.Status.ToString(),
                resolution = d.Resolution
            })
            .ToList();

        return Ok(new
        {
            examTitle = attempt.Exam.Title,
            examinerName = attempt.Exam.Owner.FullName,
            submittedAt = attempt.SubmittedAt,
            score = attempt.TotalScore,
            totalMarks = attempt.Exam.TotalMarks,
            percentage = pct,
            passed,
            passPercentage = attempt.Exam.PassPercentage,
            breakdown,
            disputeWindowEndsAt,
            disputes,
            hasReport = attempt.ResultReports.Any(r => r.RevokedAt == null)
        });
    }

    [HttpGet("attempts/{attemptId:guid}/audit")]
    public async Task<IActionResult> GetAttemptAudit(Guid attemptId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var attempt = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.Id == attemptId && a.UserId == userId && !a.IsSandbox && a.Exam.ResultsPublishedAt != null)
            .Include(a => a.Exam)
            .Include(a => a.TimeExtensions)
            .Include(a => a.ScoreHistories)
            .Include(a => a.Disputes)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Result not found.");

        var events = new List<(DateTime At, string Event, string Details)>
        {
            (attempt.StartedAt, "Started", $"Started exam \"{attempt.Exam.Title}\"")
        };

        foreach (var ext in attempt.TimeExtensions)
        {
            events.Add((ext.GrantedAt, "TimeExtended", $"+{ext.Minutes} min granted: {ext.Reason}"));
        }

        if (attempt.SubmittedAt.HasValue)
        {
            events.Add((attempt.SubmittedAt.Value, attempt.Status.ToString(), $"Attempt finalized as {attempt.Status}"));
        }

        foreach (var sh in attempt.ScoreHistories)
        {
            events.Add((sh.ChangedAt, "ScoreUpdated", $"Marks updated {sh.OldMarks:0.##} -> {sh.NewMarks:0.##}: {sh.Reason}"));
        }

        foreach (var d in attempt.Disputes)
        {
            events.Add((d.CreatedAt, "DisputeFiled", $"{d.Category} dispute opened"));
            if (d.ResolvedAt.HasValue)
            {
                events.Add((d.ResolvedAt.Value, "DisputeResolved", $"Dispute {d.Status}: {d.Resolution}"));
            }
        }

        return Ok(events.OrderBy(e => e.At).Select(e => new { at = e.At, @event = e.Event, details = e.Details }));
    }

    [HttpGet("my/disputes")]
    public async Task<IActionResult> GetMyDisputes(CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var items = await _db.Disputes
            .AsNoTracking()
            .Where(d => d.Attempt.UserId == userId)
            .Include(d => d.AttemptQuestion)
            .Include(d => d.Attempt)
                .ThenInclude(a => a.Exam)
            .OrderByDescending(d => d.CreatedAt)
            .Select(d => new
            {
                id = d.Id,
                attemptId = d.AttemptId,
                examTitle = d.Attempt.Exam.Title,
                attemptQuestionId = d.AttemptQuestionId,
                questionOrder = d.AttemptQuestion.Order,
                category = d.Category.ToString(),
                reason = d.Reason,
                status = d.Status.ToString(),
                resolution = d.Resolution,
                createdAt = d.CreatedAt
            })
            .ToListAsync(ct);

        return Ok(items);
    }

    [HttpPost("attempts/{attemptId:guid}/disputes")]
    public async Task<IActionResult> CreateDispute(
        Guid attemptId,
        [FromBody] CreateDisputeRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var attempt = await _db.Attempts
            .Include(a => a.Exam)
            .Include(a => a.AttemptQuestions)
            .Include(a => a.Disputes)
            .FirstOrDefaultAsync(a => a.Id == attemptId &&
                                      a.UserId == userId &&
                                      !a.IsSandbox &&
                                      a.Exam.ResultsPublishedAt != null, ct)
            ?? throw new NotFoundAppException("Result not found.");

        var windowEnd = attempt.Exam.ResultsPublishedAt!.Value.AddHours(attempt.Exam.DisputeWindowHours);
        if (nowUtc > windowEnd)
        {
            throw new ValidationAppException("DisputeWindowClosed", "The dispute window for this exam has ended.");
        }

        var aq = attempt.AttemptQuestions.FirstOrDefault(q => q.Id == req.AttemptQuestionId)
            ?? throw new NotFoundAppException("Question not found in attempt.");

        if (attempt.Disputes.Any(d => d.AttemptQuestionId == req.AttemptQuestionId && d.Status == DisputeStatus.Open))
        {
            throw new ConflictAppException("DuplicateOpenDispute", "An open dispute already exists for this question.");
        }

        var dispute = new Dispute
        {
            Id = Guid.NewGuid(),
            AttemptId = attemptId,
            AttemptQuestionId = req.AttemptQuestionId,
            Category = req.Category,
            Reason = req.Reason.Trim(),
            Status = DisputeStatus.Open,
            CreatedAt = nowUtc
        };

        _db.Disputes.Add(dispute);
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            id = dispute.Id,
            attemptId = dispute.AttemptId,
            attemptQuestionId = dispute.AttemptQuestionId,
            questionOrder = aq.Order,
            category = dispute.Category.ToString(),
            reason = dispute.Reason,
            status = dispute.Status.ToString(),
            resolution = dispute.Resolution,
            createdAt = dispute.CreatedAt
        });
    }
}
