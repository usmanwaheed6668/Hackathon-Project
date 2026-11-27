using ExamShield.Api.DTOs;
using ExamShield.Core.Enums;
using ExamShield.Core.Exceptions;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize(Roles = nameof(Role.Admin))]
public sealed class AdminOversightController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly TimeProvider _timeProvider;

    public AdminOversightController(ExamDbContext db, TimeProvider timeProvider)
    {
        _db = db;
        _timeProvider = timeProvider;
    }

    [HttpGet("exams")]
    public async Task<IActionResult> ListExams(
        [FromQuery] ExamStatus? status,
        [FromQuery] string? search,
        [FromQuery] Guid? examinerId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        if (search?.Length > 100) search = search[..100];
        var now = _timeProvider.GetUtcNow().UtcDateTime;

        var raw = await _db.Exams.AsNoTracking()
            .Where(e => !e.IsDeleted)
            .Select(e => new
            {
                e.Id,
                e.Title,
                e.OwnerId,
                ExaminerName = e.Owner.FullName,
                e.IsPublished,
                e.StartAtUtc,
                e.EndAtUtc,
                e.DurationMinutes,
                e.TotalMarks,
                e.ResultsPublishedAt,
                EnrolledCount = e.Enrollments.Count,
                InProgressCount = e.Attempts.Count(a => !a.IsSandbox && a.Status == AttemptStatus.InProgress),
                SubmittedCount = e.Attempts.Count(a => !a.IsSandbox && a.Status != AttemptStatus.InProgress),
                GradedCount = e.Attempts.Count(a => !a.IsSandbox && a.Status != AttemptStatus.InProgress && a.IsGraded),
            })
            .ToListAsync(ct);

        var mapped = raw.Select(e =>
        {
            var st = !e.IsPublished
                ? ExamStatus.Draft
                : (e.StartAtUtc.HasValue && now < e.StartAtUtc.Value)
                    ? ExamStatus.Upcoming
                    : (e.InProgressCount > 0 || (e.EndAtUtc.HasValue && now < e.EndAtUtc.Value))
                        ? ExamStatus.Ongoing
                        : ExamStatus.Completed;
            return new
            {
                examId = e.Id,
                e.Title,
                examinerId = e.OwnerId,
                e.ExaminerName,
                Status = st,
                startAt = e.StartAtUtc,
                endAt = e.EndAtUtc,
                e.DurationMinutes,
                e.TotalMarks,
                e.EnrolledCount,
                e.InProgressCount,
                e.SubmittedCount,
                e.GradedCount,
                resultsPublished = e.ResultsPublishedAt.HasValue,
            };
        }).ToList();

        var counts = new
        {
            All = mapped.Count,
            Draft = mapped.Count(x => x.Status == ExamStatus.Draft),
            Upcoming = mapped.Count(x => x.Status == ExamStatus.Upcoming),
            Ongoing = mapped.Count(x => x.Status == ExamStatus.Ongoing),
            Completed = mapped.Count(x => x.Status == ExamStatus.Completed),
        };

        var filtered = mapped.Where(e =>
            (!status.HasValue || e.Status == status.Value) &&
            (!examinerId.HasValue || e.examinerId == examinerId.Value) &&
            (string.IsNullOrWhiteSpace(search) ||
             e.Title.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase) ||
             e.ExaminerName.Contains(search.Trim(), StringComparison.OrdinalIgnoreCase)))
            .ToList();

        var items = filtered.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new { items, total = filtered.Count, counts, page, pageSize });
    }

    [HttpGet("exams/summary")]
    public async Task<IActionResult> ExamSummary(CancellationToken ct)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var (dayStart, dayEnd) = TimeHelper.GetKarachiDayBoundsUtc(now);

        var exams = await _db.Exams.AsNoTracking()
            .Where(e => !e.IsDeleted && e.IsPublished)
            .Select(e => new
            {
                e.StartAtUtc,
                e.EndAtUtc,
                HasInProgress = e.Attempts.Any(a => !a.IsSandbox && a.Status == AttemptStatus.InProgress)
            })
            .ToListAsync(ct);

        var ongoingExams = exams.Count(e =>
            (!e.StartAtUtc.HasValue || now >= e.StartAtUtc.Value) &&
            (e.HasInProgress || (e.EndAtUtc.HasValue && now < e.EndAtUtc.Value)));

        var attemptsInProgress = await _db.Attempts.CountAsync(a => !a.IsSandbox && a.Status == AttemptStatus.InProgress, ct);
        var submissionsToday = await _db.Attempts.CountAsync(a => !a.IsSandbox && a.SubmittedAt >= dayStart && a.SubmittedAt < dayEnd, ct);
        var incidentSignalsToday = await _db.Incidents.CountAsync(i => !i.Attempt.IsSandbox && i.ServerTime >= dayStart && i.ServerTime < dayEnd, ct);

        return Ok(new
        {
            ongoingExams,
            attemptsInProgress,
            submissionsToday,
            incidentSignalsToday,
            serverNow = now
        });
    }

    [HttpGet("exams/{id:guid}")]
    public async Task<IActionResult> ExamDetail(Guid id, CancellationToken ct)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var e = await _db.Exams.AsNoTracking()
            .Where(x => x.Id == id && !x.IsDeleted)
            .Select(x => new
            {
                x.Id,
                x.Title,
                x.OwnerId,
                ExaminerName = x.Owner.FullName,
                x.IsPublished,
                x.StartAtUtc,
                x.EndAtUtc,
                x.DurationMinutes,
                x.TotalMarks,
                x.Instructions,
                x.PassPercentage,
                x.ShuffleQuestions,
                x.ShuffleOptions,
                x.ResultsPublishedAt,
                QuestionCount = x.ExamQuestions.Count,
                EnrolledCount = x.Enrollments.Count,
                InProgressCount = x.Attempts.Count(a => !a.IsSandbox && a.Status == AttemptStatus.InProgress),
                SubmittedCount = x.Attempts.Count(a => !a.IsSandbox && a.Status != AttemptStatus.InProgress),
                GradedCount = x.Attempts.Count(a => !a.IsSandbox && a.Status != AttemptStatus.InProgress && a.IsGraded),
            })
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundAppException("NotFound", "Exam not found.");

        var status = !e.IsPublished
            ? ExamStatus.Draft
            : (e.StartAtUtc.HasValue && now < e.StartAtUtc.Value)
                ? ExamStatus.Upcoming
                : (e.InProgressCount > 0 || (e.EndAtUtc.HasValue && now < e.EndAtUtc.Value))
                    ? ExamStatus.Ongoing
                    : ExamStatus.Completed;

        return Ok(new
        {
            examId = e.Id,
            e.Title,
            examinerId = e.OwnerId,
            e.ExaminerName,
            status,
            startAt = e.StartAtUtc,
            endAt = e.EndAtUtc,
            e.DurationMinutes,
            e.TotalMarks,
            e.EnrolledCount,
            e.InProgressCount,
            e.SubmittedCount,
            e.GradedCount,
            resultsPublished = e.ResultsPublishedAt.HasValue,
            instructions = e.Instructions.Split('\n', StringSplitOptions.RemoveEmptyEntries),
            e.PassPercentage,
            e.QuestionCount,
            e.ShuffleQuestions,
            e.ShuffleOptions,
        });
    }

    [HttpGet("questions")]
    public async Task<IActionResult> ListQuestions(
        [FromQuery] string? search,
        [FromQuery] string? category,
        [FromQuery] Difficulty? difficulty,
        [FromQuery] QuestionType? type,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);
        if (search?.Length > 100) search = search[..100];

        var q = _db.Questions.AsNoTracking().Where(x => !x.IsArchived);
        if (!string.IsNullOrWhiteSpace(category)) q = q.Where(x => x.Category.Name == category);
        if (difficulty.HasValue) q = q.Where(x => x.Difficulty == difficulty.Value);
        if (type.HasValue) q = q.Where(x => x.Type == type.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            q = q.Where(x => x.Text.ToLower().Contains(term));
        }

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderBy(x => x.Category.Name).ThenBy(x => x.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new
            {
                x.Id,
                x.Type,
                x.Text,
                Category = x.Category.Name,
                x.Difficulty,
                marks = x.DefaultMarks,
                createdByName = x.CreatedBy.FullName,
                usedInExams = x.ExamQuestions.Count(eq => !eq.Exam.IsDeleted),
            })
            .ToListAsync(ct);

        return Ok(new { items, total, page, pageSize });
    }

    [HttpGet("questions/filters")]
    public async Task<IActionResult> QuestionFilters(CancellationToken ct)
    {
        var categories = await _db.Categories.AsNoTracking().OrderBy(c => c.Name).Select(c => c.Name).ToListAsync(ct);
        return Ok(new { categories });
    }

    [HttpGet("questions/{id:guid}")]
    public async Task<IActionResult> QuestionDetail(Guid id, CancellationToken ct)
    {
        var q = await _db.Questions.AsNoTracking()
            .Where(x => x.Id == id && !x.IsArchived)
            .Select(x => new
            {
                x.Id,
                x.Type,
                x.Text,
                Category = x.Category.Name,
                x.Difficulty,
                marks = x.DefaultMarks,
                createdByName = x.CreatedBy.FullName,
                usedInExams = x.ExamQuestions.Count(eq => !eq.Exam.IsDeleted),
                options = x.Options.OrderBy(o => o.Order).Select(o => new { o.Id, o.Text, o.IsCorrect }),
                markingScheme = x.ModelAnswer,
            })
            .FirstOrDefaultAsync(ct) ?? throw new NotFoundAppException("NotFound", "Question not found.");

        return Ok(q);
    }

    [HttpGet("audit-logs")]
    public async Task<IActionResult> AuditLogs(
        [FromQuery] AdminAuditAction? action,
        [FromQuery] Guid? actorId,
        [FromQuery] DateTime? from,
        [FromQuery] DateTime? to,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var q = _db.AdminAuditLogs.AsNoTracking();
        if (action.HasValue) q = q.Where(a => a.Action == action.Value);
        if (actorId.HasValue) q = q.Where(a => a.ActorId == actorId.Value);
        if (from.HasValue) q = q.Where(a => a.At >= from.Value);
        if (to.HasValue) q = q.Where(a => a.At <= to.Value.AddDays(1));

        var total = await q.CountAsync(ct);
        var items = await q
            .OrderByDescending(a => a.At)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(a => new { a.Id, a.At, a.ActorName, a.Action, targetName = a.Target, a.Details })
            .ToListAsync(ct);

        return Ok(new { items, total, page, pageSize });
    }
}
