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
[Route("api/attempts/{attemptId:guid}")]
[Authorize(Roles = "Candidate,Examiner")]
public sealed class CandidateAttemptsController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;
    private readonly int _graceSeconds;

    public CandidateAttemptsController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider,
        IConfiguration config)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
        _graceSeconds = config.GetValue<int?>("Exam:GraceSeconds") ?? 10;
    }

    [HttpGet]
    public async Task<IActionResult> GetAttempt(Guid attemptId, CancellationToken ct)
    {
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var attempt = await LoadAuthorizedAttemptAsync(attemptId, includeGraph: true, ct);

        if (await TryAutoSubmitIfExpiredAsync(attempt, nowUtc, ct))
        {
            await _db.SaveChangesAsync(ct);
        }

        var announcements = await _db.Announcements
            .AsNoTracking()
            .Where(a => a.ExamId == attempt.ExamId)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new
            {
                id = a.Id,
                message = a.Message,
                sentAt = a.CreatedAt
            })
            .ToListAsync(ct);

        // Zero answer-key leak: NEVER return isCorrect, modelAnswer, or awardedMarks here.
        var questions = attempt.AttemptQuestions
            .OrderBy(q => q.Order)
            .Select(q => new
            {
                attemptQuestionId = q.Id,
                order = q.Order,
                type = q.Type.ToString(),
                text = q.Text,
                marks = q.Marks,
                options = q.Options.OrderBy(o => o.Order).Select(o => new
                {
                    id = o.Id,
                    text = o.Text
                }),
                answer = q.Answer is null
                    ? new
                    {
                        selectedOptionIds = Array.Empty<Guid>(),
                        writtenText = string.Empty,
                        isMarkedForReview = false,
                        savedAt = (DateTime?)null
                    }
                    : new
                    {
                        selectedOptionIds = q.Answer.Selections.Select(s => s.AttemptOptionId).ToArray(),
                        writtenText = q.Answer.WrittenText ?? string.Empty,
                        isMarkedForReview = q.Answer.IsMarkedForReview,
                        savedAt = q.Answer.SavedAt
                    }
            })
            .ToList();

        return Ok(new
        {
            attemptId = attempt.Id,
            examId = attempt.ExamId,
            examTitle = attempt.Exam.Title,
            isSandbox = attempt.IsSandbox,
            status = attempt.Status.ToString(),
            startedAt = attempt.StartedAt,
            submittedAt = attempt.SubmittedAt,
            durationMinutes = attempt.Exam.DurationMinutes ?? 0,
            serverNow = nowUtc,
            deadline = attempt.Deadline,
            totalMarks = attempt.Exam.TotalMarks,
            questions,
            scratchpad = attempt.Scratchpad?.Content ?? string.Empty,
            announcements
        });
    }

    [HttpPut("answers/{attemptQuestionId:guid}")]
    public async Task<IActionResult> SaveAnswer(
        Guid attemptId,
        Guid attemptQuestionId,
        [FromBody] SaveAnswerRequest req,
        CancellationToken ct)
    {
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var attempt = await LoadAuthorizedAttemptAsync(attemptId, includeGraph: true, ct);

        if (await TryAutoSubmitIfExpiredAsync(attempt, nowUtc, ct) || attempt.Status != AttemptStatus.InProgress)
        {
            await _db.SaveChangesAsync(ct);
            throw new ConflictAppException("AttemptClosed", "The time limit for this attempt has passed.");
        }

        var aq = attempt.AttemptQuestions.FirstOrDefault(q => q.Id == attemptQuestionId)
            ?? throw new NotFoundAppException("Question not found in this attempt.");

        if (aq.Answer is not null && req.ClientSeq <= aq.Answer.ClientSeq)
        {
            return Ok(new { savedAt = aq.Answer.SavedAt ?? nowUtc, clientSeq = aq.Answer.ClientSeq });
        }

        await ApplyAnswerAsync(aq, req.SelectedOptionIds, req.WrittenText, req.IsMarkedForReview, req.ClientSeq, nowUtc);
        attempt.LastSeenAt = nowUtc;
        if (req.ClientSeq > attempt.LastClientSeq) attempt.LastClientSeq = req.ClientSeq;

        await _db.SaveChangesAsync(ct);
        return Ok(new { savedAt = nowUtc, clientSeq = req.ClientSeq });
    }

    [HttpPost("sync")]
    public async Task<IActionResult> SyncAttempt(
        Guid attemptId,
        [FromBody] SyncAttemptRequest req,
        CancellationToken ct)
    {
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var attempt = await LoadAuthorizedAttemptAsync(attemptId, includeGraph: true, ct);

        var closed = await TryAutoSubmitIfExpiredAsync(attempt, nowUtc, ct) || attempt.Status != AttemptStatus.InProgress;
        var accepted = new List<object>();
        var rejected = new List<object>();

        if (req.Answers is { Count: > 0 })
        {
            foreach (var item in req.Answers)
            {
                if (closed)
                {
                    rejected.Add(new { attemptQuestionId = item.AttemptQuestionId, reason = "AttemptClosed" });
                    continue;
                }

                var aq = attempt.AttemptQuestions.FirstOrDefault(q => q.Id == item.AttemptQuestionId);
                if (aq is null)
                {
                    rejected.Add(new { attemptQuestionId = item.AttemptQuestionId, reason = "NotFound" });
                    continue;
                }

                if (aq.Answer is not null && item.ClientSeq <= aq.Answer.ClientSeq)
                {
                    accepted.Add(new { attemptQuestionId = item.AttemptQuestionId, clientSeq = aq.Answer.ClientSeq });
                    continue;
                }

                await ApplyAnswerAsync(aq, item.SelectedOptionIds, item.WrittenText, item.IsMarkedForReview, item.ClientSeq, nowUtc);
                if (item.ClientSeq > attempt.LastClientSeq) attempt.LastClientSeq = item.ClientSeq;
                accepted.Add(new { attemptQuestionId = item.AttemptQuestionId, clientSeq = item.ClientSeq });
            }

            if (closed && rejected.Count > 0)
            {
                _db.Incidents.Add(new Incident
                {
                    Id = Guid.NewGuid(),
                    AttemptId = attempt.Id,
                    Type = IncidentType.LateSyncRejected,
                    ServerTime = nowUtc,
                    Details = $"Rejected {rejected.Count} late answer sync item(s)"
                });
            }
        }

        if (req.Incidents is { Count: > 0 })
        {
            foreach (var inc in req.Incidents)
            {
                _db.Incidents.Add(new Incident
                {
                    Id = Guid.NewGuid(),
                    AttemptId = attempt.Id,
                    Type = inc.Type,
                    ClientTime = inc.At?.ToUniversalTime(),
                    ServerTime = nowUtc,
                    Details = inc.Details ?? string.Empty
                });
            }
        }

        attempt.LastSeenAt = nowUtc;
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            accepted,
            rejected,
            serverNow = nowUtc,
            status = attempt.Status.ToString()
        });
    }

    [HttpPost("heartbeat")]
    public async Task<IActionResult> Heartbeat(
        Guid attemptId,
        [FromQuery] Guid? lastAnnouncementId = null,
        CancellationToken ct = default)
    {
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var attempt = await LoadAuthorizedAttemptAsync(attemptId, includeGraph: true, ct);

        if (attempt.Status == AttemptStatus.InProgress)
        {
            var gapSeconds = (int)(nowUtc - attempt.LastSeenAt).TotalSeconds;
            if (gapSeconds > 45)
            {
                var maxPossible = Math.Max(0, (int)(nowUtc - attempt.StartedAt).TotalSeconds);
                attempt.VerifiedOfflineSeconds = Math.Min(maxPossible, attempt.VerifiedOfflineSeconds + gapSeconds);
            }

            var deviceId = Request.Headers["X-Device-Id"].FirstOrDefault();
            if (!string.IsNullOrWhiteSpace(deviceId))
            {
                if (!string.IsNullOrWhiteSpace(attempt.LastDeviceId) &&
                    !string.Equals(attempt.LastDeviceId, deviceId, StringComparison.Ordinal))
                {
                    _db.Incidents.Add(new Incident
                    {
                        Id = Guid.NewGuid(),
                        AttemptId = attempt.Id,
                        Type = IncidentType.DeviceResume,
                        ServerTime = nowUtc,
                        Details = "Resumed attempt from a different browser/device session."
                    });
                }
                attempt.LastDeviceId = deviceId;
            }

            attempt.LastSeenAt = nowUtc;
            await TryAutoSubmitIfExpiredAsync(attempt, nowUtc, ct);
            await _db.SaveChangesAsync(ct);
        }

        DateTime? afterSentAt = null;
        if (lastAnnouncementId.HasValue)
        {
            afterSentAt = await _db.Announcements
                .AsNoTracking()
                .Where(a => a.Id == lastAnnouncementId.Value && a.ExamId == attempt.ExamId)
                .Select(a => (DateTime?)a.CreatedAt)
                .FirstOrDefaultAsync(ct);
        }

        var newAnnouncements = await _db.Announcements
            .AsNoTracking()
            .Where(a => a.ExamId == attempt.ExamId && (!afterSentAt.HasValue || a.CreatedAt > afterSentAt.Value))
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new
            {
                id = a.Id,
                message = a.Message,
                sentAt = a.CreatedAt
            })
            .ToListAsync(ct);

        return Ok(new
        {
            serverNow = nowUtc,
            deadline = attempt.Deadline,
            status = attempt.Status.ToString(),
            newAnnouncements
        });
    }

    [HttpPost("incidents")]
    public async Task<IActionResult> PostIncident(
        Guid attemptId,
        [FromBody] PostIncidentRequest req,
        CancellationToken ct)
    {
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var attempt = await LoadAuthorizedAttemptAsync(attemptId, includeGraph: false, ct);

        _db.Incidents.Add(new Incident
        {
            Id = Guid.NewGuid(),
            AttemptId = attempt.Id,
            Type = req.Type,
            ClientTime = req.At?.ToUniversalTime(),
            ServerTime = nowUtc,
            Details = req.Details?.Trim() ?? string.Empty
        });

        await _db.SaveChangesAsync(ct);
        return Ok(new { logged = true });
    }

    [HttpPut("scratchpad")]
    public async Task<IActionResult> SaveScratchpad(
        Guid attemptId,
        [FromBody] SaveScratchpadRequest req,
        CancellationToken ct)
    {
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var attempt = await LoadAuthorizedAttemptAsync(attemptId, includeGraph: false, ct);

        if (attempt.Status != AttemptStatus.InProgress)
        {
            throw new ConflictAppException("AttemptClosed", "Cannot update scratchpad after submission.");
        }

        var pad = await _db.Scratchpads.FirstOrDefaultAsync(s => s.AttemptId == attemptId, ct);
        if (pad is null)
        {
            _db.Scratchpads.Add(new Scratchpad
            {
                Id = Guid.NewGuid(),
                AttemptId = attemptId,
                Content = req.Content ?? string.Empty,
                UpdatedAt = nowUtc
            });
        }
        else
        {
            pad.Content = req.Content ?? string.Empty;
            pad.UpdatedAt = nowUtc;
        }

        await _db.SaveChangesAsync(ct);
        return Ok(new { updatedAt = nowUtc });
    }

    [HttpPost("submit")]
    public async Task<IActionResult> SubmitAttempt(Guid attemptId, CancellationToken ct)
    {
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var attempt = await LoadAuthorizedAttemptAsync(attemptId, includeGraph: true, ct);

        if (attempt.Status is AttemptStatus.Submitted or AttemptStatus.AutoSubmitted)
        {
            return Ok(new
            {
                attemptId = attempt.Id,
                status = attempt.Status.ToString(),
                submittedAt = attempt.SubmittedAt
            });
        }

        var isLate = nowUtc > attempt.Deadline.AddSeconds(_graceSeconds);
        attempt.Status = isLate ? AttemptStatus.AutoSubmitted : AttemptStatus.Submitted;
        attempt.SubmittedAt = isLate ? attempt.Deadline : nowUtc;
        FinalizeAttemptScoring(attempt);

        if (!attempt.IsSandbox)
        {
            _db.ExamAuditLogs.Add(new ExamAuditLog
            {
                Id = Guid.NewGuid(),
                ExamId = attempt.ExamId,
                At = nowUtc,
                ActorId = attempt.UserId,
                Action = ExamAuditAction.ExamUpdated,
                Target = attempt.Id.ToString(),
                Details = $"Candidate attempt {attempt.Status}"
            });
        }

        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            attemptId = attempt.Id,
            status = attempt.Status.ToString(),
            submittedAt = attempt.SubmittedAt
        });
    }

    private async Task<Attempt> LoadAuthorizedAttemptAsync(Guid attemptId, bool includeGraph, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        IQueryable<Attempt> query = _db.Attempts.Include(a => a.Exam);

        if (includeGraph)
        {
            query = query
                .Include(a => a.Scratchpad)
                .Include(a => a.AttemptQuestions)
                    .ThenInclude(aq => aq.Options)
                .Include(a => a.AttemptQuestions)
                    .ThenInclude(aq => aq.Answer!)
                        .ThenInclude(ans => ans.Selections);
        }

        var attempt = await query.FirstOrDefaultAsync(a => a.Id == attemptId, ct)
            ?? throw new NotFoundAppException("Attempt not found.");

        if (attempt.UserId != userId)
        {
            throw new NotFoundAppException("Attempt not found.");
        }

        if (attempt.IsSandbox && _currentUser.Role != Role.Examiner)
        {
            throw new ForbiddenAppException("Sandbox attempts are restricted to examiners.");
        }

        return attempt;
    }

    private async Task<bool> TryAutoSubmitIfExpiredAsync(Attempt attempt, DateTime nowUtc, CancellationToken ct)
    {
        if (attempt.Status != AttemptStatus.InProgress || nowUtc <= attempt.Deadline.AddSeconds(_graceSeconds))
        {
            return false;
        }

        attempt.Status = AttemptStatus.AutoSubmitted;
        attempt.SubmittedAt = attempt.Deadline;
        FinalizeAttemptScoring(attempt);

        if (!attempt.IsSandbox)
        {
            _db.ExamAuditLogs.Add(new ExamAuditLog
            {
                Id = Guid.NewGuid(),
                ExamId = attempt.ExamId,
                At = nowUtc,
                ActorId = attempt.UserId,
                Action = ExamAuditAction.ExamUpdated,
                Target = attempt.Id.ToString(),
                Details = "Attempt auto-submitted on deadline expiry"
            });
        }

        await Task.CompletedTask;
        return true;
    }

    private async Task ApplyAnswerAsync(
        AttemptQuestion aq,
        List<Guid>? selectedOptionIds,
        string? writtenText,
        bool isMarkedForReview,
        long clientSeq,
        DateTime nowUtc)
    {
        var validOptionIds = aq.Options.Select(o => o.Id).ToHashSet();
        var filteredSelections = (selectedOptionIds ?? new List<Guid>())
            .Where(id => validOptionIds.Contains(id))
            .Distinct()
            .ToList();

        if (aq.Type == QuestionType.SingleChoice && filteredSelections.Count > 1)
        {
            filteredSelections = filteredSelections.Take(1).ToList();
        }

        if (aq.Answer is null)
        {
            var answer = new Answer
            {
                Id = Guid.NewGuid(),
                AttemptQuestionId = aq.Id,
                WrittenText = aq.Type == QuestionType.Written ? writtenText : null,
                IsMarkedForReview = isMarkedForReview,
                ClientSeq = clientSeq,
                SavedAt = nowUtc
            };
            foreach (var optId in filteredSelections)
            {
                answer.Selections.Add(new AnswerSelection
                {
                    Id = Guid.NewGuid(),
                    AnswerId = answer.Id,
                    AttemptOptionId = optId
                });
            }
            aq.Answer = answer;
            _db.Answers.Add(answer);
        }
        else
        {
            aq.Answer.WrittenText = aq.Type == QuestionType.Written ? writtenText : null;
            aq.Answer.IsMarkedForReview = isMarkedForReview;
            aq.Answer.ClientSeq = clientSeq;
            aq.Answer.SavedAt = nowUtc;

            _db.AnswerSelections.RemoveRange(aq.Answer.Selections);
            aq.Answer.Selections.Clear();
            foreach (var optId in filteredSelections)
            {
                _db.AnswerSelections.Add(new AnswerSelection
                {
                    Id = Guid.NewGuid(),
                    AnswerId = aq.Answer.Id,
                    AttemptOptionId = optId
                });
            }
        }

        await Task.CompletedTask;
    }

    private static void FinalizeAttemptScoring(Attempt attempt)
    {
        var hasWritten = false;
        foreach (var q in attempt.AttemptQuestions)
        {
            if (q.Type == QuestionType.Written)
            {
                hasWritten = true;
                continue;
            }

            var selected = q.Answer?.Selections.Select(s => s.AttemptOptionId).ToArray() ?? Array.Empty<Guid>();
            var (awarded, _) = GradingCalculator.ScoreQuestion(q, selected, q.Answer?.WrittenText);
            q.AwardedMarks = awarded ?? 0m;
        }

        GradingCalculator.RecalculateAttemptTotals(attempt);
        attempt.IsGraded = !hasWritten;
    }
}
