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
[Route("api/examiner")]
[Authorize(Roles = "Examiner")]
public sealed class ExaminerGradingController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;

    public ExaminerGradingController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
    }

    [HttpGet("exams/{examId:guid}/grading")]
    public async Task<IActionResult> GetGradingQueue(
        Guid examId,
        [FromQuery] GradingTab tab = GradingTab.NeedsGrading,
        [FromQuery] string? search = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var exam = await _db.Exams
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var prefs = await _db.UserPreferences
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);
        var blind = prefs?.BlindGrading ?? false;

        var scripts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == examId && !a.IsSandbox && a.Status != AttemptStatus.InProgress)
            .Include(a => a.User)
            .Include(a => a.AttemptQuestions)
            .Include(a => a.Disputes)
            .OrderBy(a => a.SubmittedAt ?? a.StartedAt)
            .ToListAsync(ct);

        var mapped = scripts.Select((s, idx) =>
        {
            var autoQuestions = s.AttemptQuestions.Where(q => q.Type != QuestionType.Written).ToList();
            var writtenQuestions = s.AttemptQuestions.Where(q => q.Type == QuestionType.Written).ToList();
            var autoMax = autoQuestions.Sum(q => q.Marks);
            var mcqCorrect = autoQuestions.Count(q => (q.AwardedMarks ?? 0m) >= q.Marks && q.Marks > 0m);
            var writtenGraded = writtenQuestions.Count(q => q.AwardedMarks.HasValue);
            var writtenPending = writtenQuestions.Count - writtenGraded;
            var hasDispute = s.Disputes.Any(d => d.Status == DisputeStatus.Open);

            return new
            {
                attemptId = s.Id,
                candidateLabel = blind ? $"Candidate #{idx + 1}" : s.User.FullName,
                email = blind ? "Hidden (Blind grading)" : s.User.Email,
                submittedAt = s.SubmittedAt,
                autoScore = s.AutoScore,
                autoMax,
                mcqCorrect,
                mcqTotal = autoQuestions.Count,
                writtenPending,
                writtenGraded,
                writtenTotal = writtenQuestions.Count,
                totalScore = s.TotalScore,
                totalMarks = exam.TotalMarks,
                isGraded = s.IsGraded,
                hasDispute
            };
        }).ToList();

        var counts = new
        {
            NeedsGrading = mapped.Count(m => !m.isGraded),
            All = mapped.Count,
            Disputed = mapped.Count(m => m.hasDispute)
        };

        var q = search?.Trim().ToLowerInvariant();
        var filtered = mapped.Where(m =>
        {
            if (tab == GradingTab.NeedsGrading && m.isGraded) return false;
            if (tab == GradingTab.Disputed && !m.hasDispute) return false;
            if (!string.IsNullOrEmpty(q) &&
                !m.candidateLabel.ToLowerInvariant().Contains(q) &&
                !m.email.ToLowerInvariant().Contains(q))
                return false;
            return true;
        }).ToList();

        var nextUngraded = mapped.FirstOrDefault(m => !m.isGraded)?.attemptId;
        var avgAuto = mapped.Count > 0 ? Math.Round(mapped.Average(m => m.autoScore), 1) : 0m;

        return Ok(new
        {
            examTitle = exam.Title,
            tiles = new
            {
                totalSubmissions = mapped.Count,
                fullyGraded = mapped.Count(m => m.isGraded),
                pendingWritten = mapped.Count(m => !m.isGraded),
                avgAutoScore = avgAuto,
                autoMax = mapped.FirstOrDefault()?.autoMax ?? 0m
            },
            counts,
            items = filtered.Skip((page - 1) * pageSize).Take(pageSize).ToList(),
            total = filtered.Count,
            nextUngradedAttemptId = nextUngraded,
            page,
            pageSize
        });
    }

    [HttpGet("attempts/{attemptId:guid}/script")]
    public async Task<IActionResult> GetScript(Guid attemptId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var script = await _db.Attempts
            .AsNoTracking()
            .Include(a => a.Exam)
            .Include(a => a.User)
            .Include(a => a.AttemptQuestions)
                .ThenInclude(aq => aq.Options)
            .Include(a => a.AttemptQuestions)
                .ThenInclude(aq => aq.Answer!)
                    .ThenInclude(ans => ans.Selections)
            .Include(a => a.Incidents)
            .FirstOrDefaultAsync(a => a.Id == attemptId && !a.IsSandbox && a.Exam.OwnerId == userId, ct)
            ?? throw new NotFoundAppException("Script not found.");

        var prefs = await _db.UserPreferences
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);
        var blind = prefs?.BlindGrading ?? false;

        var siblingIds = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == script.ExamId && !a.IsSandbox && a.Status != AttemptStatus.InProgress)
            .OrderBy(a => a.SubmittedAt ?? a.StartedAt)
            .Select(a => new { a.Id, a.IsGraded })
            .ToListAsync(ct);

        var idx = siblingIds.FindIndex(x => x.Id == attemptId);
        var nextUngraded = siblingIds.FirstOrDefault(x => !x.IsGraded && x.Id != attemptId)?.Id;

        var questions = script.AttemptQuestions
            .OrderBy(q => q.Order)
            .Select(q =>
            {
                var selectedIds = q.Answer?.Selections.Select(s => s.AttemptOptionId).ToHashSet() ?? new HashSet<Guid>();
                var writtenText = q.Answer?.WrittenText ?? string.Empty;
                var wordCount = string.IsNullOrWhiteSpace(writtenText)
                    ? 0
                    : writtenText.Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries).Length;

                return new
                {
                    attemptQuestionId = q.Id,
                    order = q.Order,
                    type = q.Type.ToString(),
                    text = q.Text,
                    marks = q.Marks,
                    isAutoGraded = q.Type != QuestionType.Written,
                    options = q.Options.OrderBy(o => o.Order).Select(o => new
                    {
                        id = o.Id,
                        text = o.Text,
                        isCorrect = o.IsCorrect,
                        selected = selectedIds.Contains(o.Id)
                    }),
                    writtenText,
                    wordCount,
                    modelAnswer = q.ModelAnswer ?? string.Empty,
                    awardedMarks = q.AwardedMarks,
                    feedback = q.Feedback ?? string.Empty,
                    state = GradingCalculator.GetQuestionState(q).ToString()
                };
            })
            .ToList();

        var signals = script.Incidents
            .GroupBy(i => i.Type)
            .Select(g => new { type = g.Key.ToString(), count = g.Count() })
            .ToList();

        return Ok(new
        {
            attemptId = script.Id,
            examId = script.ExamId,
            examTitle = script.Exam.Title,
            candidateLabel = blind ? $"Candidate #{idx + 1}" : script.User.FullName,
            submittedAt = script.SubmittedAt,
            status = script.Status.ToString(),
            autoScore = script.AutoScore,
            writtenScore = script.WrittenScore,
            totalMarks = script.Exam.TotalMarks,
            isGraded = script.IsGraded,
            resultsPublished = script.Exam.ResultsPublishedAt is not null,
            nextUngradedAttemptId = nextUngraded,
            questions,
            signals
        });
    }

    [HttpPut("attempts/{attemptId:guid}/questions/{attemptQuestionId:guid}/grade")]
    public async Task<IActionResult> GradeQuestion(
        Guid attemptId,
        Guid attemptQuestionId,
        [FromBody] GradeQuestionRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var attempt = await _db.Attempts
            .Include(a => a.Exam)
            .Include(a => a.AttemptQuestions)
            .FirstOrDefaultAsync(a => a.Id == attemptId && !a.IsSandbox && a.Exam.OwnerId == userId, ct)
            ?? throw new NotFoundAppException("Script not found.");

        if (attempt.Exam.ResultsPublishedAt is not null)
        {
            throw new ConflictAppException("ResultsPublished", "Results are published. Resolve disputes instead.");
        }

        var q = attempt.AttemptQuestions.FirstOrDefault(x => x.Id == attemptQuestionId)
            ?? throw new NotFoundAppException("Question not found.");

        if (req.AwardedMarks < 0m || req.AwardedMarks > q.Marks || Math.Round(req.AwardedMarks * 2m) != req.AwardedMarks * 2m)
        {
            throw new ValidationAppException("ValidationError", $"Marks must be between 0 and {q.Marks:0.##} in 0.5 steps.");
        }

        var oldMarks = q.AwardedMarks ?? 0m;
        q.AwardedMarks = req.AwardedMarks;
        q.Feedback = req.Feedback?.Trim();
        q.GradedById = userId;
        q.GradedAt = nowUtc;

        if (oldMarks != req.AwardedMarks)
        {
            _db.ScoreHistories.Add(new ScoreHistory
            {
                Id = Guid.NewGuid(),
                AttemptId = attempt.Id,
                AttemptQuestionId = q.Id,
                OldMarks = oldMarks,
                NewMarks = req.AwardedMarks,
                Reason = "Examiner grading",
                ChangedById = userId,
                ChangedAt = nowUtc,
                AfterPublication = false
            });
        }

        GradingCalculator.RecalculateAttemptTotals(attempt);
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            awardedMarks = q.AwardedMarks,
            writtenScore = attempt.WrittenScore,
            total = attempt.TotalScore
        });
    }

    [HttpPost("attempts/{attemptId:guid}/finalize")]
    public async Task<IActionResult> FinalizeScript(Guid attemptId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var attempt = await _db.Attempts
            .Include(a => a.Exam)
            .Include(a => a.User)
            .Include(a => a.AttemptQuestions)
            .FirstOrDefaultAsync(a => a.Id == attemptId && !a.IsSandbox && a.Exam.OwnerId == userId, ct)
            ?? throw new NotFoundAppException("Script not found.");

        if (attempt.AttemptQuestions.Any(q => q.Type == QuestionType.Written && !q.AwardedMarks.HasValue))
        {
            throw new ConflictAppException("WrittenPending", "All written questions must be graded before finalizing.");
        }

        GradingCalculator.RecalculateAttemptTotals(attempt);
        attempt.IsGraded = true;

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = attempt.ExamId,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.GradingFinalized,
            Target = attempt.User.Email,
            Details = $"Finalized script {attempt.Id} ({attempt.TotalScore:0.##}/{attempt.Exam.TotalMarks:0.##})"
        });

        await _db.SaveChangesAsync(ct);
        return Ok(new { finalized = true, attemptId = attempt.Id, totalScore = attempt.TotalScore });
    }
}
