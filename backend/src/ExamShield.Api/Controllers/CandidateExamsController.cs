using ExamShield.Core.Entities;
using ExamShield.Core.Enums;
using ExamShield.Core.Exceptions;
using ExamShield.Core.Interfaces;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api/my/exams")]
[Authorize(Roles = "Candidate")]
public sealed class CandidateExamsController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;

    public CandidateExamsController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
    }

    [HttpGet]
    public async Task<IActionResult> GetMyExams(CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exams = await _db.Exams
            .AsNoTracking()
            .Where(e => !e.IsDeleted && e.IsPublished && e.Enrollments.Any(en => en.CandidateId == userId))
            .Include(e => e.Owner)
            .Include(e => e.ExamQuestions)
            .ToListAsync(ct);

        var examIds = exams.Select(e => e.Id).ToList();
        var attemptsByExam = await _db.Attempts
            .AsNoTracking()
            .Where(a => examIds.Contains(a.ExamId) && a.UserId == userId && !a.IsSandbox)
            .ToDictionaryAsync(a => a.ExamId, a => a, ct);

        var available = new List<object>();
        var upcoming = new List<object>();
        var completed = new List<object>();

        foreach (var exam in exams.OrderBy(e => e.StartAtUtc))
        {
            attemptsByExam.TryGetValue(exam.Id, out var att);
            var attStatus = att?.Status;
            if (att is not null && att.Status == AttemptStatus.InProgress && nowUtc > att.Deadline)
            {
                attStatus = AttemptStatus.AutoSubmitted;
            }

            var item = new
            {
                examId = exam.Id,
                title = exam.Title,
                examinerName = exam.Owner.FullName,
                startAt = exam.StartAtUtc,
                endAt = exam.EndAtUtc,
                durationMinutes = exam.DurationMinutes ?? 0,
                totalMarks = exam.TotalMarks,
                questionCount = exam.ExamQuestions.Count,
                attemptId = att?.Id,
                attemptStatus = attStatus?.ToString(),
                resultsPublished = exam.ResultsPublishedAt is not null
            };

            if (attStatus is AttemptStatus.Submitted or AttemptStatus.AutoSubmitted ||
                (exam.EndAtUtc.HasValue && nowUtc >= exam.EndAtUtc.Value && attStatus != AttemptStatus.InProgress))
            {
                completed.Add(item);
            }
            else if (exam.StartAtUtc.HasValue && nowUtc < exam.StartAtUtc.Value)
            {
                upcoming.Add(item);
            }
            else
            {
                available.Add(item);
            }
        }

        return Ok(new { serverNow = nowUtc, available, upcoming, completed });
    }

    [HttpGet("{examId:guid}")]
    public async Task<IActionResult> GetExamDetail(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && !e.IsDeleted && e.IsPublished && e.Enrollments.Any(en => en.CandidateId == userId))
            .Include(e => e.Owner)
            .Include(e => e.ExamQuestions)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var att = await _db.Attempts
            .AsNoTracking()
            .FirstOrDefaultAsync(a => a.ExamId == examId && a.UserId == userId && !a.IsSandbox, ct);

        var attStatus = att?.Status;
        if (att is not null && att.Status == AttemptStatus.InProgress && nowUtc > att.Deadline)
        {
            attStatus = AttemptStatus.AutoSubmitted;
        }

        return Ok(new
        {
            examId = exam.Id,
            title = exam.Title,
            examinerName = exam.Owner.FullName,
            startAt = exam.StartAtUtc,
            endAt = exam.EndAtUtc,
            durationMinutes = exam.DurationMinutes ?? 0,
            totalMarks = exam.TotalMarks,
            questionCount = exam.ExamQuestions.Count,
            attemptId = att?.Id,
            attemptStatus = attStatus?.ToString(),
            resultsPublished = exam.ResultsPublishedAt is not null,
            serverNow = nowUtc,
            instructions = string.IsNullOrWhiteSpace(exam.Instructions)
                ? Array.Empty<string>()
                : exam.Instructions.Split(new[] { "\r\n", "\n" }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries),
            passPercentage = exam.PassPercentage,
            multiSelectScoring = exam.MultiSelectScoring.ToString()
        });
    }

    [HttpPost("{examId:guid}/start")]
    public async Task<IActionResult> StartExam(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && !e.IsDeleted && e.IsPublished && e.Enrollments.Any(en => en.CandidateId == userId))
            .Include(e => e.ExamQuestions)
                .ThenInclude(eq => eq.Question)
                    .ThenInclude(q => q.Options)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var existing = await _db.Attempts
            .FirstOrDefaultAsync(a => a.ExamId == examId && a.UserId == userId && !a.IsSandbox, ct);

        if (existing is not null)
        {
            if (existing.Status == AttemptStatus.InProgress && nowUtc > existing.Deadline)
            {
                existing.Status = AttemptStatus.AutoSubmitted;
                existing.SubmittedAt = existing.Deadline;
                await _db.SaveChangesAsync(ct);
            }

            if (existing.Status != AttemptStatus.InProgress)
            {
                throw new ConflictAppException("AlreadySubmitted", "You have already submitted an attempt for this exam.");
            }

            existing.LastSeenAt = nowUtc;
            await _db.SaveChangesAsync(ct);
            return Ok(new { attemptId = existing.Id });
        }

        if (!exam.StartAtUtc.HasValue || nowUtc < exam.StartAtUtc.Value)
        {
            throw new ValidationAppException("NotYetOpen", "This exam has not opened yet.");
        }
        if (!exam.EndAtUtc.HasValue || nowUtc >= exam.EndAtUtc.Value)
        {
            throw new ValidationAppException("Closed", "The examination window has closed.");
        }

        var duration = exam.DurationMinutes ?? 60;
        var windowDeadline = exam.EndAtUtc.Value;
        var durationDeadline = nowUtc.AddMinutes(duration);
        var deadline = durationDeadline < windowDeadline ? durationDeadline : windowDeadline;

        var attempt = new Attempt
        {
            Id = Guid.NewGuid(),
            ExamId = exam.Id,
            UserId = userId,
            IsSandbox = false,
            Status = AttemptStatus.InProgress,
            StartedAt = nowUtc,
            Deadline = deadline,
            LastSeenAt = nowUtc,
            LastDeviceId = Request.Headers["X-Device-Id"].FirstOrDefault()
        };

        var orderedQuestions = exam.ExamQuestions.OrderBy(eq => eq.Order).ToList();
        if (exam.ShuffleQuestions)
        {
            orderedQuestions = orderedQuestions.OrderBy(_ => Random.Shared.Next()).ToList();
        }

        for (var i = 0; i < orderedQuestions.Count; i++)
        {
            var eq = orderedQuestions[i];
            var aq = new AttemptQuestion
            {
                Id = Guid.NewGuid(),
                AttemptId = attempt.Id,
                SourceQuestionId = eq.QuestionId,
                Order = i + 1,
                Type = eq.Question.Type,
                Text = eq.Question.Text,
                Marks = eq.Marks,
                ScoringRule = exam.MultiSelectScoring,
                ModelAnswer = eq.Question.ModelAnswer
            };

            var opts = eq.Question.Options.OrderBy(o => o.Order).ToList();
            if (exam.ShuffleOptions)
            {
                opts = opts.OrderBy(_ => Random.Shared.Next()).ToList();
            }

            for (var j = 0; j < opts.Count; j++)
            {
                aq.Options.Add(new AttemptOption
                {
                    Id = Guid.NewGuid(),
                    AttemptQuestionId = aq.Id,
                    Text = opts[j].Text,
                    IsCorrect = opts[j].IsCorrect,
                    Order = j + 1
                });
            }

            attempt.AttemptQuestions.Add(aq);
        }

        try
        {
            _db.Attempts.Add(attempt);
            await _db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            var raceAttempt = await _db.Attempts
                .AsNoTracking()
                .FirstOrDefaultAsync(a => a.ExamId == examId && a.UserId == userId && !a.IsSandbox, ct);
            if (raceAttempt is not null)
            {
                if (raceAttempt.Status != AttemptStatus.InProgress)
                    throw new ConflictAppException("AlreadySubmitted", "You have already submitted an attempt for this exam.");
                return Ok(new { attemptId = raceAttempt.Id });
            }
            throw;
        }

        return Ok(new { attemptId = attempt.Id });
    }
}
