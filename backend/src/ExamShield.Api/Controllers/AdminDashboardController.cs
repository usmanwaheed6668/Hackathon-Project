using ExamShield.Core.Enums;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Api.Controllers;

[ApiController]
[Route("api/admin/dashboard")]
[Authorize(Roles = nameof(Role.Admin))]
public sealed class AdminDashboardController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly TimeProvider _timeProvider;

    public AdminDashboardController(ExamDbContext db, TimeProvider timeProvider)
    {
        _db = db;
        _timeProvider = timeProvider;
    }

    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var now = _timeProvider.GetUtcNow().UtcDateTime;
        var (dayStart, dayEnd) = TimeHelper.GetKarachiDayBoundsUtc(now);

        var users = await _db.Users.AsNoTracking()
            .Select(u => new { u.Id, u.FullName, u.Email, u.Role, u.IsActive, u.CreatedAt })
            .ToListAsync(ct);

        var totalUsers = users.Count;
        var activeUsers = users.Count(u => u.IsActive);
        var usersByRole = new
        {
            Admin = users.Count(u => u.Role == Role.Admin),
            Examiner = users.Count(u => u.Role == Role.Examiner),
            Candidate = users.Count(u => u.Role == Role.Candidate),
        };

        var exams = await _db.Exams.AsNoTracking()
            .Where(e => !e.IsDeleted)
            .Select(e => new
            {
                e.Id,
                e.Title,
                ExaminerName = e.Owner.FullName,
                e.IsPublished,
                e.StartAtUtc,
                e.EndAtUtc,
                e.DurationMinutes,
                HasInProgress = e.Attempts.Any(a => !a.IsSandbox && a.Status == AttemptStatus.InProgress)
            })
            .ToListAsync(ct);

        var examsWithStatus = exams.Select(e =>
        {
            var status = !e.IsPublished
                ? ExamStatus.Draft
                : (e.StartAtUtc.HasValue && now < e.StartAtUtc.Value)
                    ? ExamStatus.Upcoming
                    : (e.HasInProgress || (e.EndAtUtc.HasValue && now < e.EndAtUtc.Value))
                        ? ExamStatus.Ongoing
                        : ExamStatus.Completed;
            return new { e.Id, e.Title, e.ExaminerName, Status = status, e.StartAtUtc, e.EndAtUtc, e.DurationMinutes };
        }).ToList();

        var examsByStatus = new
        {
            Draft = examsWithStatus.Count(e => e.Status == ExamStatus.Draft),
            Upcoming = examsWithStatus.Count(e => e.Status == ExamStatus.Upcoming),
            Ongoing = examsWithStatus.Count(e => e.Status == ExamStatus.Ongoing),
            Completed = examsWithStatus.Count(e => e.Status == ExamStatus.Completed),
        };

        var todayAttempts = await _db.Attempts.AsNoTracking()
            .Where(a => !a.IsSandbox && a.StartedAt >= dayStart && a.StartedAt < dayEnd)
            .Select(a => a.Status)
            .ToListAsync(ct);

        var attemptsToday = new
        {
            total = todayAttempts.Count,
            inProgress = todayAttempts.Count(s => s == AttemptStatus.InProgress),
            submitted = todayAttempts.Count(s => s == AttemptStatus.Submitted),
            autoSubmitted = todayAttempts.Count(s => s == AttemptStatus.AutoSubmitted),
        };

        var openDisputesCount = await _db.Disputes.CountAsync(d => d.Status == DisputeStatus.Open, ct);
        var oldestDispute = await _db.Disputes.AsNoTracking()
            .Where(d => d.Status == DisputeStatus.Open)
            .OrderBy(d => d.CreatedAt)
            .Select(d => new { examTitle = d.Attempt.Exam.Title, d.CreatedAt })
            .FirstOrDefaultAsync(ct);

        var recentUsers = users
            .OrderByDescending(u => u.CreatedAt)
            .Take(5)
            .Select(u => new { u.Id, u.FullName, u.Email, u.Role, u.IsActive, u.CreatedAt })
            .ToList();

        var recentExams = examsWithStatus
            .OrderByDescending(e => e.StartAtUtc ?? DateTime.MinValue)
            .Take(4)
            .Select(e => new { examId = e.Id, e.Title, e.ExaminerName, e.Status, startAt = e.StartAtUtc, endAt = e.EndAtUtc, e.DurationMinutes })
            .ToList();

        return Ok(new
        {
            serverNow = now,
            totalUsers,
            activeUsers,
            usersByRole,
            examsByStatus,
            activeExamWindows = examsByStatus.Ongoing,
            attemptsToday,
            openDisputes = new { count = openDisputesCount, oldest = oldestDispute },
            recentUsers,
            recentExams
        });
    }
}
