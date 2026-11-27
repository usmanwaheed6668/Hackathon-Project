using ExamShield.Core.Enums;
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
public sealed class ExaminerDashboardController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;

    public ExaminerDashboardController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
    }

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard(CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var myExams = await _db.Exams
            .AsNoTracking()
            .Where(e => e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.Enrollments)
            .ToListAsync(ct);

        var myExamIds = myExams.Select(e => e.Id).ToList();

        var attempts = await _db.Attempts
            .AsNoTracking()
            .Where(a => myExamIds.Contains(a.ExamId) && !a.IsSandbox)
            .ToListAsync(ct);

        var inProgressExamIds = attempts
            .Where(a => a.Status == AttemptStatus.InProgress)
            .Select(a => a.ExamId)
            .ToHashSet();

        var examsWithStatus = myExams.Select(e => new
        {
            Exam = e,
            Status = ExamLifecycleService.ComputeStatus(e, inProgressExamIds.Contains(e.Id), nowUtc)
        }).ToList();

        var liveExams = examsWithStatus.Where(x => x.Status == ExamStatus.Ongoing).ToList();
        var upcomingExams = examsWithStatus
            .Where(x => x.Status == ExamStatus.Upcoming)
            .OrderBy(x => x.Exam.StartAtUtc)
            .ToList();
        var completedExams = examsWithStatus.Where(x => x.Status == ExamStatus.Completed).ToList();

        object? live = null;
        if (liveExams.Count > 0)
        {
            var first = liveExams[0].Exam;
            var onlineCount = attempts.Count(a =>
                a.ExamId == first.Id &&
                a.Status == AttemptStatus.InProgress &&
                (nowUtc - a.LastSeenAt).TotalSeconds <= 45);
            live = new
            {
                examId = first.Id,
                title = first.Title,
                enrolled = first.Enrollments.Count,
                online = onlineCount,
                startedAt = first.StartAtUtc,
                elapsedSeconds = first.StartAtUtc.HasValue
                    ? Math.Max(0, (int)(nowUtc - first.StartAtUtc.Value).TotalSeconds)
                    : 0,
                endAt = first.EndAtUtc,
                count = liveExams.Count
            };
        }

        object? upcoming = null;
        if (upcomingExams.Count > 0)
        {
            var next = upcomingExams[0].Exam;
            upcoming = new
            {
                examId = next.Id,
                title = next.Title,
                startAt = next.StartAtUtc,
                enrolled = next.Enrollments.Count,
                count = upcomingExams.Count
            };
        }

        var pendingScripts = 0;
        var gradedScripts = 0;
        var totalScripts = 0;
        var gradingExams = new List<object>();
        var readyToPublish = new List<object>();

        foreach (var item in completedExams)
        {
            var ex = item.Exam;
            var scripts = attempts
                .Where(a => a.ExamId == ex.Id && a.Status != AttemptStatus.InProgress)
                .ToList();
            var pending = scripts.Count(s => !s.IsGraded);
            var graded = scripts.Count(s => s.IsGraded);
            pendingScripts += pending;
            gradedScripts += graded;
            totalScripts += scripts.Count;

            if (pending > 0)
            {
                gradingExams.Add(new { examId = ex.Id, title = ex.Title, pending });
            }
            else if (scripts.Count > 0 && ex.ResultsPublishedAt is null)
            {
                readyToPublish.Add(new { examId = ex.Id, title = ex.Title, gradedCount = graded });
            }
        }

        var activity = await _db.ExamAuditLogs
            .AsNoTracking()
            .Where(a => myExamIds.Contains(a.ExamId))
            .OrderByDescending(a => a.At)
            .Take(8)
            .Select(a => new
            {
                at = a.At,
                kind = a.Action.ToString(),
                text = a.Details,
                examId = a.ExamId
            })
            .ToListAsync(ct);

        var activeAttempts = attempts.Where(a => a.Status == AttemptStatus.InProgress).ToList();
        var onlineNow = activeAttempts.Count(a => (nowUtc - a.LastSeenAt).TotalSeconds <= 45);

        var activeAttemptIds = attempts.Select(a => a.Id).ToList();
        var todayUtc = nowUtc.Date;
        var incidents = await _db.Incidents
            .AsNoTracking()
            .Where(i => activeAttemptIds.Contains(i.AttemptId) && i.ServerTime >= todayUtc)
            .ToListAsync(ct);

        var signalCounts = Enum.GetValues<IncidentType>()
            .ToDictionary(t => t.ToString(), t => incidents.Count(i => i.Type == t));

        var openDisputes = await _db.Disputes
            .AsNoTracking()
            .CountAsync(d => activeAttemptIds.Contains(d.AttemptId) && d.Status == DisputeStatus.Open, ct);

        return Ok(new
        {
            serverNow = nowUtc,
            live,
            upcoming,
            grading = new
            {
                pendingScripts,
                gradedScripts,
                totalScripts,
                exams = gradingExams
            },
            readyToPublish,
            activity,
            health = new
            {
                onlineNow,
                activeAttempts = activeAttempts.Count,
                incidentSignalsToday = signalCounts,
                openDisputes
            }
        });
    }

    [HttpGet("audit")]
    public async Task<IActionResult> GetAllAudit(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 15,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = from log in _db.ExamAuditLogs.AsNoTracking()
                    join ex in _db.Exams.AsNoTracking() on log.ExamId equals ex.Id
                    where ex.OwnerId == userId && !ex.IsDeleted
                    orderby log.At descending
                    select new
                    {
                        id = log.Id,
                        examId = log.ExamId,
                        examTitle = ex.Title,
                        at = log.At,
                        action = log.Action.ToString(),
                        target = log.Target,
                        details = log.Details
                    };

        var total = await query.CountAsync(ct);
        var items = await query.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);

        return Ok(new { items, total, page, pageSize });
    }
}
