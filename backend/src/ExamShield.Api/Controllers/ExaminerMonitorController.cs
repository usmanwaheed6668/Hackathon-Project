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
public sealed class ExaminerMonitorController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;
    private readonly int _policyCapMinutes;

    public ExaminerMonitorController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider,
        IConfiguration config)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
        _policyCapMinutes = config.GetValue<int?>("Exam:MaxTimeGrantCapMinutes") ?? 60;
    }

    [HttpGet("exams/{examId:guid}/monitor")]
    public async Task<IActionResult> GetMonitor(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.ExamQuestions)
            .Include(e => e.Enrollments)
                .ThenInclude(en => en.Candidate)
            .Include(e => e.Announcements)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var attempts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == examId && !a.IsSandbox)
            .Include(a => a.AttemptQuestions)
                .ThenInclude(aq => aq.Answer!)
                    .ThenInclude(ans => ans.Selections)
            .Include(a => a.Incidents)
            .ToListAsync(ct);

        var attemptsByUser = attempts.ToDictionary(a => a.UserId, a => a);
        var hasInProgress = attempts.Any(a => a.Status == AttemptStatus.InProgress);
        var status = ExamLifecycleService.ComputeStatus(exam, hasInProgress, nowUtc);

        var participants = exam.Enrollments
            .OrderBy(en => en.Candidate.FullName)
            .Select(en =>
            {
                if (!attemptsByUser.TryGetValue(en.CandidateId, out var att))
                {
                    return new
                    {
                        candidateId = en.CandidateId,
                        attemptId = (Guid?)null,
                        fullName = en.Candidate.FullName,
                        email = en.Candidate.Email,
                        state = nameof(ParticipantState.NotStarted),
                        lastSeenAt = (DateTime?)null,
                        submittedAt = (DateTime?)null,
                        answered = 0,
                        questionCount = exam.ExamQuestions.Count,
                        deadline = (DateTime?)null,
                        flagCount = 0,
                        incidents = Array.Empty<object>(),
                        maxGrantableMinutes = 0
                    };
                }

                var isSubmitted = att.Status is AttemptStatus.Submitted or AttemptStatus.AutoSubmitted;
                var isOnline = !isSubmitted && (nowUtc - att.LastSeenAt).TotalSeconds <= 45;
                var state = isSubmitted
                    ? att.Status.ToString()
                    : isOnline
                        ? nameof(ParticipantState.Online)
                        : nameof(ParticipantState.Offline);

                var answered = att.AttemptQuestions.Count(aq =>
                    aq.Answer is not null &&
                    (aq.Type == QuestionType.Written
                        ? !string.IsNullOrWhiteSpace(aq.Answer.WrittenText)
                        : aq.Answer.Selections.Count > 0));

                var maxGrantable = isSubmitted
                    ? 0
                    : ExamLifecycleService.ComputeMaxGrantableMinutes(
                        att.VerifiedOfflineSeconds,
                        att.GrantedMinutes,
                        _policyCapMinutes);

                return new
                {
                    candidateId = en.CandidateId,
                    attemptId = (Guid?)att.Id,
                    fullName = en.Candidate.FullName,
                    email = en.Candidate.Email,
                    state,
                    lastSeenAt = (DateTime?)att.LastSeenAt,
                    submittedAt = att.SubmittedAt,
                    answered,
                    questionCount = att.AttemptQuestions.Count,
                    deadline = (DateTime?)att.Deadline,
                    flagCount = att.Incidents.Count,
                    incidents = att.Incidents.OrderByDescending(i => i.ServerTime).Select(i => new
                    {
                        id = i.Id,
                        type = i.Type.ToString(),
                        at = i.ServerTime,
                        details = i.Details
                    }).ToArray<object>(),
                    maxGrantableMinutes = maxGrantable
                };
            })
            .ToList();

        var tiles = new
        {
            enrolled = participants.Count,
            started = participants.Count(p => p.state != nameof(ParticipantState.NotStarted)),
            submitted = participants.Count(p => p.state == nameof(AttemptStatus.Submitted) || p.state == nameof(AttemptStatus.AutoSubmitted)),
            online = participants.Count(p => p.state == nameof(ParticipantState.Online)),
            offline = participants.Count(p => p.state == nameof(ParticipantState.Offline))
        };

        var userNames = exam.Enrollments.ToDictionary(e => e.CandidateId, e => e.Candidate.FullName);
        var incidents = attempts
            .SelectMany(a => a.Incidents.Select(i => new
            {
                id = i.Id,
                type = i.Type.ToString(),
                at = i.ServerTime,
                details = i.Details,
                candidateName = userNames.GetValueOrDefault(a.UserId, "Candidate"),
                attemptId = a.Id
            }))
            .OrderByDescending(i => i.at)
            .ToList();

        var announcements = exam.Announcements
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new
            {
                id = a.Id,
                message = a.Message,
                sentAt = a.CreatedAt
            })
            .ToList();

        return Ok(new
        {
            serverNow = nowUtc,
            examTitle = exam.Title,
            status = status.ToString(),
            endAt = exam.EndAtUtc,
            tiles,
            participants,
            announcements,
            incidents
        });
    }

    [HttpPost("exams/{examId:guid}/announcements")]
    public async Task<IActionResult> SendAnnouncement(
        Guid examId,
        [FromBody] SendAnnouncementRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .FirstOrDefaultAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var announcement = new Announcement
        {
            Id = Guid.NewGuid(),
            ExamId = examId,
            Message = req.Message.Trim(),
            CreatedAt = nowUtc
        };

        _db.Announcements.Add(announcement);
        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = examId,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.AnnouncementSent,
            Target = exam.Title,
            Details = announcement.Message
        });

        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            id = announcement.Id,
            message = announcement.Message,
            sentAt = announcement.CreatedAt
        });
    }

    [HttpGet("attempts/{attemptId:guid}/time-grant-info")]
    public async Task<IActionResult> GetTimeGrantInfo(Guid attemptId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var attempt = await _db.Attempts
            .AsNoTracking()
            .Include(a => a.Exam)
            .Include(a => a.User)
            .FirstOrDefaultAsync(a => a.Id == attemptId && !a.IsSandbox && a.Exam.OwnerId == userId, ct)
            ?? throw new NotFoundAppException("Attempt not found.");

        var maxGrantable = ExamLifecycleService.ComputeMaxGrantableMinutes(
            attempt.VerifiedOfflineSeconds,
            attempt.GrantedMinutes,
            _policyCapMinutes);

        return Ok(new
        {
            attemptId = attempt.Id,
            candidateName = attempt.User.FullName,
            verifiedOfflineSeconds = attempt.VerifiedOfflineSeconds,
            alreadyGrantedMinutes = attempt.GrantedMinutes,
            policyCapMinutes = _policyCapMinutes,
            maxGrantableMinutes = maxGrantable,
            currentDeadline = attempt.Deadline
        });
    }

    [HttpPost("attempts/{attemptId:guid}/extend-time")]
    public async Task<IActionResult> ExtendTime(
        Guid attemptId,
        [FromBody] ExtendTimeRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var attempt = await _db.Attempts
            .Include(a => a.Exam)
            .Include(a => a.User)
            .FirstOrDefaultAsync(a => a.Id == attemptId && !a.IsSandbox && a.Exam.OwnerId == userId, ct)
            ?? throw new NotFoundAppException("Attempt not found.");

        if (attempt.Status != AttemptStatus.InProgress)
        {
            throw new ConflictAppException("AttemptClosed", "Cannot extend time for a submitted attempt.");
        }

        var maxGrantable = ExamLifecycleService.ComputeMaxGrantableMinutes(
            attempt.VerifiedOfflineSeconds,
            attempt.GrantedMinutes,
            _policyCapMinutes);

        if (req.Minutes > maxGrantable)
        {
            throw new ConflictAppException(
                "ExceedsVerifiedOffline",
                $"Requested {req.Minutes} minute(s) exceeds the maximum grantable {maxGrantable} minute(s) based on verified offline time and policy cap.");
        }

        var oldDeadline = attempt.Deadline;
        var baseTime = attempt.Deadline > nowUtc ? attempt.Deadline : nowUtc;
        var newDeadline = baseTime.AddMinutes(req.Minutes);

        attempt.Deadline = newDeadline;
        attempt.GrantedMinutes += req.Minutes;

        _db.TimeExtensions.Add(new TimeExtension
        {
            Id = Guid.NewGuid(),
            AttemptId = attempt.Id,
            Minutes = req.Minutes,
            Reason = req.Reason.Trim(),
            GrantedById = userId,
            GrantedAt = nowUtc,
            PreviousDeadline = oldDeadline,
            NewDeadline = newDeadline
        });

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = attempt.ExamId,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.TimeGranted,
            Target = attempt.User.Email,
            Details = $"Granted +{req.Minutes} min to {attempt.User.FullName}: {req.Reason.Trim()}"
        });

        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            attemptId = attempt.Id,
            minutesGranted = req.Minutes,
            newDeadline = attempt.Deadline,
            alreadyGrantedMinutes = attempt.GrantedMinutes
        });
    }
}
