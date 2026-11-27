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
[Route("api/examiner/exams")]
[Authorize(Roles = "Examiner")]
public sealed class ExaminerExamsController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;

    public ExaminerExamsController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
    }

    [HttpGet]
    public async Task<IActionResult> GetExams(
        [FromQuery] string? status,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var myExams = await _db.Exams
            .AsNoTracking()
            .Where(e => e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.ExamQuestions)
            .Include(e => e.Enrollments)
            .OrderByDescending(e => e.StartAtUtc ?? DateTime.MaxValue)
            .ToListAsync(ct);

        var examIds = myExams.Select(e => e.Id).ToList();
        var attempts = await _db.Attempts
            .AsNoTracking()
            .Where(a => examIds.Contains(a.ExamId) && !a.IsSandbox)
            .ToListAsync(ct);

        var mapped = myExams.Select(e =>
        {
            var examAttempts = attempts.Where(a => a.ExamId == e.Id).ToList();
            var hasInProgress = examAttempts.Any(a => a.Status == AttemptStatus.InProgress);
            var st = ExamLifecycleService.ComputeStatus(e, hasInProgress, nowUtc);
            var submittedCount = examAttempts.Count(a => a.Status != AttemptStatus.InProgress);
            var pendingGradingCount = examAttempts.Count(a => a.Status != AttemptStatus.InProgress && !a.IsGraded);

            return new
            {
                examId = e.Id,
                title = e.Title,
                status = st.ToString(),
                startAt = e.StartAtUtc,
                endAt = e.EndAtUtc,
                durationMinutes = e.DurationMinutes ?? 0,
                questionCount = e.ExamQuestions.Count,
                totalMarks = e.TotalMarks,
                enrolledCount = e.Enrollments.Count,
                submittedCount,
                pendingGradingCount,
                resultsPublished = e.ResultsPublishedAt is not null
            };
        }).ToList();

        var counts = new
        {
            All = mapped.Count,
            Ongoing = mapped.Count(m => m.status == nameof(ExamStatus.Ongoing)),
            Upcoming = mapped.Count(m => m.status == nameof(ExamStatus.Upcoming)),
            Completed = mapped.Count(m => m.status == nameof(ExamStatus.Completed)),
            Draft = mapped.Count(m => m.status == nameof(ExamStatus.Draft))
        };

        var ongoingIds = mapped.Where(m => m.status == nameof(ExamStatus.Ongoing)).Select(m => m.examId).ToHashSet();
        var connectedNow = attempts.Count(a =>
            ongoingIds.Contains(a.ExamId) &&
            a.Status == AttemptStatus.InProgress &&
            (nowUtc - a.LastSeenAt).TotalSeconds <= 45);

        var nextUpcoming = mapped
            .Where(m => m.status == nameof(ExamStatus.Upcoming) && m.startAt.HasValue)
            .OrderBy(m => m.startAt)
            .FirstOrDefault();

        var tiles = new
        {
            liveSessions = counts.Ongoing,
            connectedNow,
            nextUpcomingAt = nextUpcoming?.startAt,
            totalSubmissions = mapped.Sum(m => m.submittedCount),
            drafts = counts.Draft
        };

        var q = search?.Trim().ToLowerInvariant();
        var filtered = mapped.Where(m =>
        {
            if (!string.IsNullOrEmpty(status) && !string.Equals(m.status, status, StringComparison.OrdinalIgnoreCase))
                return false;
            if (!string.IsNullOrEmpty(q) && !m.title.ToLowerInvariant().Contains(q))
                return false;
            return true;
        }).ToList();

        var items = filtered.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new { items, total = filtered.Count, counts, tiles, page, pageSize });
    }

    [HttpPost]
    public async Task<IActionResult> CreateExam([FromBody] CreateExamRequest req, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;
        var tomorrow = nowUtc.AddDays(1);
        var trimmed = string.IsNullOrWhiteSpace(req.Title) ? "Untitled Exam" : req.Title.Trim();

        var exam = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = userId,
            Title = trimmed,
            Instructions = string.Empty,
            StartAtUtc = tomorrow,
            EndAtUtc = tomorrow.AddHours(3),
            DurationMinutes = 60,
            TotalMarks = 20m,
            PassPercentage = 50,
            MultiSelectScoring = MultiSelectScoring.PartialWithPenalty,
            DisputeWindowHours = 48,
            IsPublished = false,
            RowVersion = Guid.NewGuid().ToByteArray()
        };

        _db.Exams.Add(exam);
        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = exam.Id,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.ExamCreated,
            Target = exam.Title,
            Details = $"Created draft exam \"{trimmed}\""
        });
        await _db.SaveChangesAsync(ct);

        return Ok(new { examId = exam.Id });
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteExam(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var exam = await _db.Exams
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        if (exam.IsPublished)
        {
            throw new ConflictAppException("ExamLocked", "Only draft exams can be deleted.");
        }

        exam.IsDeleted = true;
        exam.RowVersion = Guid.NewGuid().ToByteArray();
        await _db.SaveChangesAsync(ct);

        return NoContent();
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetExam(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.ExamQuestions)
                .ThenInclude(eq => eq.Question)
                    .ThenInclude(q => q.Category)
            .Include(e => e.Enrollments)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var realAttempts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == id && !a.IsSandbox)
            .Select(a => a.Status)
            .ToListAsync(ct);

        var attemptsExist = realAttempts.Count > 0;
        var hasInProgress = realAttempts.Any(s => s == AttemptStatus.InProgress);
        var status = ExamLifecycleService.ComputeStatus(exam, hasInProgress, nowUtc);
        var locked = exam.IsPublished &&
                     (status == ExamStatus.Ongoing || status == ExamStatus.Completed || attemptsExist);

        var questions = exam.ExamQuestions
            .OrderBy(eq => eq.Order)
            .Select(eq => new
            {
                questionId = eq.QuestionId,
                order = eq.Order,
                type = eq.Question.Type.ToString(),
                text = eq.Question.Text,
                difficulty = eq.Question.Difficulty.ToString(),
                category = eq.Question.Category.Name,
                marks = eq.Marks
            })
            .ToList();

        return Ok(new
        {
            examId = exam.Id,
            title = exam.Title,
            instructions = exam.Instructions,
            startAt = exam.StartAtUtc,
            endAt = exam.EndAtUtc,
            durationMinutes = exam.DurationMinutes,
            totalMarks = exam.TotalMarks,
            passPercentage = exam.PassPercentage,
            multiSelectScoring = exam.MultiSelectScoring.ToString(),
            disputeWindowHours = exam.DisputeWindowHours,
            shuffleQuestions = exam.ShuffleQuestions,
            shuffleOptions = exam.ShuffleOptions,
            isPublished = exam.IsPublished,
            status = status.ToString(),
            locked,
            attemptsExist,
            lockReason = locked ? "Locked because candidates have started or the exam window has begun." : null,
            rowVersion = Convert.ToBase64String(exam.RowVersion),
            questions,
            assignedMarks = questions.Sum(q => q.marks),
            enrolledCount = exam.Enrollments.Count
        });
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> UpdateExam(Guid id, [FromBody] UpdateExamRequest req, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        EnsureConcurrency(exam.RowVersion, req.RowVersion);
        await EnsureExamEditableAsync(exam, nowUtc, ct);

        if (req.StartAt.HasValue && req.EndAt.HasValue && req.StartAt.Value >= req.EndAt.Value)
        {
            throw new ValidationAppException("ValidationError", "Exam end time must be after start time.");
        }

        if (req.StartAt.HasValue && req.EndAt.HasValue && req.DurationMinutes.HasValue)
        {
            var windowMinutes = (req.EndAt.Value - req.StartAt.Value).TotalMinutes;
            if (req.DurationMinutes.Value <= 0 || req.DurationMinutes.Value > windowMinutes)
            {
                throw new ValidationAppException("ValidationError", "Duration must be positive and cannot exceed the exam window.");
            }
        }

        if (req.TotalMarks <= 0)
        {
            throw new ValidationAppException("ValidationError", "Total marks must be greater than zero.");
        }

        exam.Title = req.Title.Trim();
        exam.Instructions = req.Instructions?.Trim() ?? string.Empty;
        exam.StartAtUtc = req.StartAt?.ToUniversalTime();
        exam.EndAtUtc = req.EndAt?.ToUniversalTime();
        exam.DurationMinutes = req.DurationMinutes;
        exam.TotalMarks = req.TotalMarks;
        exam.PassPercentage = req.PassPercentage;
        exam.MultiSelectScoring = req.MultiSelectScoring;
        exam.DisputeWindowHours = req.DisputeWindowHours;
        exam.ShuffleQuestions = req.ShuffleQuestions;
        exam.ShuffleOptions = req.ShuffleOptions;
        exam.RowVersion = Guid.NewGuid().ToByteArray();

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = exam.Id,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.ExamUpdated,
            Target = exam.Title,
            Details = $"Updated exam settings for \"{exam.Title}\""
        });

        await _db.SaveChangesAsync(ct);
        return await GetExam(id, ct);
    }

    [HttpPut("{id:guid}/questions")]
    public async Task<IActionResult> UpdateExamQuestions(
        Guid id,
        [FromBody] UpdateExamQuestionsRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .Include(e => e.ExamQuestions)
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        EnsureConcurrency(exam.RowVersion, req.RowVersion);
        await EnsureExamEditableAsync(exam, nowUtc, ct);

        var inputItems = req.Items ?? req.Questions ?? new List<ExamQuestionAssignmentInput>();
        var distinctIds = inputItems.Select(q => q.QuestionId).Distinct().ToList();
        if (distinctIds.Count != inputItems.Count)
        {
            throw new ValidationAppException("ValidationError", "Duplicate questions are not allowed in the same exam.");
        }

        var validCount = await _db.Questions
            .CountAsync(q => distinctIds.Contains(q.Id) && !q.IsArchived, ct);
        if (validCount != distinctIds.Count)
        {
            throw new ValidationAppException("ValidationError", "One or more selected questions do not exist or are archived.");
        }

        _db.ExamQuestions.RemoveRange(exam.ExamQuestions);
        exam.ExamQuestions.Clear();

        for (var i = 0; i < inputItems.Count; i++)
        {
            _db.ExamQuestions.Add(new ExamQuestion
            {
                Id = Guid.NewGuid(),
                ExamId = exam.Id,
                QuestionId = inputItems[i].QuestionId,
                Order = i + 1,
                Marks = inputItems[i].Marks
            });
        }

        exam.RowVersion = Guid.NewGuid().ToByteArray();
        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = exam.Id,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.ExamUpdated,
            Target = exam.Title,
            Details = $"Updated {inputItems.Count} exam question(s)"
        });

        await _db.SaveChangesAsync(ct);
        return await GetExam(id, ct);
    }

    [HttpGet("{id:guid}/candidates")]
    public async Task<IActionResult> GetCandidates(
        Guid id,
        [FromQuery] string? search,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        var exam = await _db.Exams
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var enrollments = await _db.Enrollments
            .AsNoTracking()
            .Where(en => en.ExamId == id)
            .Include(en => en.Candidate)
            .OrderBy(en => en.Candidate.FullName)
            .ToListAsync(ct);

        var attempts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == id && !a.IsSandbox)
            .ToDictionaryAsync(a => a.UserId, a => a, ct);

        var q = search?.Trim().ToLowerInvariant();
        var mapped = enrollments
            .Where(en => string.IsNullOrEmpty(q) ||
                         en.Candidate.FullName.ToLowerInvariant().Contains(q) ||
                         en.Candidate.Email.ToLowerInvariant().Contains(q))
            .Select(en =>
            {
                attempts.TryGetValue(en.CandidateId, out var att);
                var state = att is null
                    ? EnrollmentCandidateState.Enrolled
                    : att.Status == AttemptStatus.InProgress
                        ? EnrollmentCandidateState.Started
                        : EnrollmentCandidateState.Submitted;

                return new
                {
                    candidateId = en.CandidateId,
                    fullName = en.Candidate.FullName,
                    email = en.Candidate.Email,
                    enrolledAt = en.EnrolledAt,
                    state = state.ToString(),
                    canRemove = att is null
                };
            })
            .ToList();

        var items = mapped.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return Ok(new { items, total = mapped.Count, page, pageSize });
    }

    [HttpGet("{id:guid}/candidate-lookup")]
    public async Task<IActionResult> LookupCandidates(
        Guid id,
        [FromQuery] string? search,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var exists = await _db.Exams
            .AnyAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct);
        if (!exists) throw new NotFoundAppException("Exam not found.");

        var enrolledIds = await _db.Enrollments
            .AsNoTracking()
            .Where(en => en.ExamId == id)
            .Select(en => en.CandidateId)
            .ToListAsync(ct);

        var q = search?.Trim().ToLowerInvariant() ?? string.Empty;
        var candidates = await _db.Users
            .AsNoTracking()
            .Where(u => u.Role == Role.Candidate && u.IsActive && !enrolledIds.Contains(u.Id))
            .Where(u => q == string.Empty ||
                        u.FullName.ToLower().Contains(q) ||
                        u.Email.ToLower().Contains(q))
            .OrderBy(u => u.FullName)
            .Take(20)
            .Select(u => new
            {
                id = u.Id,
                fullName = u.FullName,
                email = u.Email
            })
            .ToListAsync(ct);

        return Ok(candidates);
    }

    [HttpPost("{id:guid}/candidates")]
    public async Task<IActionResult> EnrollCandidates(
        Guid id,
        [FromBody] EnrollCandidatesRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .Include(e => e.Enrollments)
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var existingIds = exam.Enrollments.Select(e => e.CandidateId).ToHashSet();
        var enrolled = 0;
        var alreadyEnrolled = 0;
        var notFound = new List<string>();

        if (req.CandidateIds is { Count: > 0 })
        {
            var users = await _db.Users
                .Where(u => req.CandidateIds.Contains(u.Id) && u.Role == Role.Candidate && u.IsActive)
                .ToListAsync(ct);
            foreach (var u in users)
            {
                if (existingIds.Add(u.Id))
                {
                    _db.Enrollments.Add(new Enrollment
                    {
                        Id = Guid.NewGuid(),
                        ExamId = id,
                        CandidateId = u.Id,
                        EnrolledAt = nowUtc
                    });
                    enrolled++;
                }
                else
                {
                    alreadyEnrolled++;
                }
            }
        }

        if (req.Emails is { Count: > 0 })
        {
            var normalized = req.Emails
                .Where(e => !string.IsNullOrWhiteSpace(e))
                .Select(e => e.Trim().ToLowerInvariant())
                .Distinct()
                .ToList();

            var usersByEmail = await _db.Users
                .Where(u => normalized.Contains(u.Email.ToLower()) && u.Role == Role.Candidate && u.IsActive)
                .ToDictionaryAsync(u => u.Email.ToLower(), u => u, ct);

            foreach (var email in normalized)
            {
                if (!usersByEmail.TryGetValue(email, out var u))
                {
                    notFound.Add(email);
                }
                else if (existingIds.Add(u.Id))
                {
                    _db.Enrollments.Add(new Enrollment
                    {
                        Id = Guid.NewGuid(),
                        ExamId = id,
                        CandidateId = u.Id,
                        EnrolledAt = nowUtc
                    });
                    enrolled++;
                }
                else
                {
                    alreadyEnrolled++;
                }
            }
        }

        if (enrolled > 0)
        {
            _db.ExamAuditLogs.Add(new ExamAuditLog
            {
                Id = Guid.NewGuid(),
                ExamId = id,
                At = nowUtc,
                ActorId = userId,
                Action = ExamAuditAction.CandidatesEnrolled,
                Target = exam.Title,
                Details = $"Enrolled {enrolled} candidate(s)"
            });
        }

        await _db.SaveChangesAsync(ct);
        return Ok(new { enrolled, alreadyEnrolled, notFound });
    }

    [HttpDelete("{id:guid}/candidates/{candidateId:guid}")]
    public async Task<IActionResult> RemoveCandidate(Guid id, Guid candidateId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var hasAttempt = await _db.Attempts
            .AnyAsync(a => a.ExamId == id && a.UserId == candidateId && !a.IsSandbox, ct);
        if (hasAttempt)
        {
            throw new ConflictAppException("AttemptStarted", "Cannot remove a candidate who has already started.");
        }

        var enrollment = await _db.Enrollments
            .FirstOrDefaultAsync(en => en.ExamId == id && en.CandidateId == candidateId, ct)
            ?? throw new NotFoundAppException("Enrollment not found.");

        _db.Enrollments.Remove(enrollment);
        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = id,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.CandidateRemoved,
            Target = candidateId.ToString(),
            Details = $"Removed candidate {candidateId}"
        });

        await _db.SaveChangesAsync(ct);
        return NoContent();
    }

    [HttpGet("{id:guid}/review")]
    public async Task<IActionResult> GetReview(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.ExamQuestions)
            .Include(e => e.Enrollments)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        return Ok(BuildReviewChecks(exam));
    }

    [HttpPost("{id:guid}/publish")]
    public async Task<IActionResult> PublishExam(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .Include(e => e.ExamQuestions)
            .Include(e => e.Enrollments)
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var (_, canPublish) = EvaluateChecks(exam);
        if (!canPublish)
        {
            throw new ConflictAppException("ChecksFailed", "Resolve all checklist items before publishing.");
        }

        exam.IsPublished = true;
        exam.PublishedAt = nowUtc;
        exam.RowVersion = Guid.NewGuid().ToByteArray();

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = id,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.ExamPublished,
            Target = exam.Title,
            Details = $"Published \"{exam.Title}\""
        });

        await _db.SaveChangesAsync(ct);
        return await GetExam(id, ct);
    }

    [HttpPost("{id:guid}/unpublish")]
    public async Task<IActionResult> UnpublishExam(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .FirstOrDefaultAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var hasAttempts = await _db.Attempts.AnyAsync(a => a.ExamId == id && !a.IsSandbox, ct);
        if (hasAttempts)
        {
            throw new ConflictAppException("AttemptsExist", "Cannot unpublish after candidates have started.");
        }

        exam.IsPublished = false;
        exam.RowVersion = Guid.NewGuid().ToByteArray();

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = id,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.ExamUnpublished,
            Target = exam.Title,
            Details = $"Unpublished \"{exam.Title}\""
        });

        await _db.SaveChangesAsync(ct);
        return await GetExam(id, ct);
    }

    [HttpPost("{id:guid}/sandbox")]
    public async Task<IActionResult> CreateSandbox(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.ExamQuestions)
                .ThenInclude(eq => eq.Question)
                    .ThenInclude(q => q.Options)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        if (exam.ExamQuestions.Count == 0)
        {
            throw new ValidationAppException("ValidationError", "Add at least one question before previewing in sandbox.");
        }

        var duration = exam.DurationMinutes ?? 60;
        var attempt = new Attempt
        {
            Id = Guid.NewGuid(),
            ExamId = exam.Id,
            UserId = userId,
            IsSandbox = true,
            Status = AttemptStatus.InProgress,
            StartedAt = nowUtc,
            Deadline = nowUtc.AddMinutes(duration),
            LastSeenAt = nowUtc,
            RowVersion = Guid.NewGuid().ToByteArray()
        };

        var ordered = exam.ExamQuestions.OrderBy(eq => eq.Order).ToList();
        for (var i = 0; i < ordered.Count; i++)
        {
            var eq = ordered[i];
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

            foreach (var opt in eq.Question.Options.OrderBy(o => o.Order))
            {
                aq.Options.Add(new AttemptOption
                {
                    Id = Guid.NewGuid(),
                    AttemptQuestionId = aq.Id,
                    Text = opt.Text,
                    IsCorrect = opt.IsCorrect,
                    Order = opt.Order
                });
            }

            attempt.AttemptQuestions.Add(aq);
        }

        _db.Attempts.Add(attempt);
        await _db.SaveChangesAsync(ct);

        return Ok(new { attemptId = attempt.Id });
    }

    [HttpGet("{id:guid}/audit")]
    public async Task<IActionResult> GetAudit(Guid id, [FromQuery] int page = 1, [FromQuery] int pageSize = 15, CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        var owns = await _db.Exams.AnyAsync(e => e.Id == id && e.OwnerId == userId && !e.IsDeleted, ct);
        if (!owns) throw new NotFoundAppException("Exam not found.");

        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 50);

        var query = _db.ExamAuditLogs
            .AsNoTracking()
            .Where(l => l.ExamId == id)
            .OrderByDescending(l => l.At);

        var total = await query.CountAsync(ct);
        var items = await query
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new
            {
                id = l.Id,
                examId = l.ExamId,
                at = l.At,
                action = l.Action.ToString(),
                target = l.Target,
                details = l.Details
            })
            .ToListAsync(ct);

        return Ok(new { items, total, page, pageSize });
    }

    private async Task EnsureExamEditableAsync(Exam exam, DateTime nowUtc, CancellationToken ct)
    {
        var realAttempts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == exam.Id && !a.IsSandbox)
            .Select(a => a.Status)
            .ToListAsync(ct);

        var hasInProgress = realAttempts.Any(s => s == AttemptStatus.InProgress);
        var status = ExamLifecycleService.ComputeStatus(exam, hasInProgress, nowUtc);
        if (exam.IsPublished && (status != ExamStatus.Upcoming || realAttempts.Count > 0))
        {
            throw new ConflictAppException("ExamLocked", "This exam is locked and cannot be edited.");
        }
    }

    private static void EnsureConcurrency(byte[] currentRowVersion, string? clientRowVersion)
    {
        if (string.IsNullOrEmpty(clientRowVersion)) return;
        var current = Convert.ToBase64String(currentRowVersion);
        if (!string.Equals(current, clientRowVersion, StringComparison.Ordinal))
        {
            throw new ConflictAppException("ConcurrencyConflict", "This exam was modified by someone else. Reload and try again.");
        }
    }

    private static object BuildReviewChecks(Exam exam)
    {
        var (checks, canPublish) = EvaluateChecks(exam);
        return new { checks, canPublish };
    }

    private static (List<object> Checks, bool CanPublish) EvaluateChecks(Exam exam)
    {
        var assignedMarks = exam.ExamQuestions.Sum(q => q.Marks);
        var hasSchedule = exam.StartAtUtc.HasValue && exam.EndAtUtc.HasValue && exam.DurationMinutes is > 0 &&
                          exam.StartAtUtc.Value < exam.EndAtUtc.Value &&
                          exam.DurationMinutes.Value <= (exam.EndAtUtc.Value - exam.StartAtUtc.Value).TotalMinutes;
        var hasQuestions = exam.ExamQuestions.Count > 0;
        var marksMatch = exam.TotalMarks > 0 && assignedMarks == exam.TotalMarks;
        var hasCandidates = exam.Enrollments.Count > 0;
        var hasInstructions = !string.IsNullOrWhiteSpace(exam.Instructions);

        var checks = new List<object>
        {
            new { key = "title", label = "Exam title is set", passed = !string.IsNullOrWhiteSpace(exam.Title) },
            new { key = "schedule", label = "Valid schedule window and duration configured", passed = hasSchedule },
            new { key = "questions", label = "At least one question assigned", passed = hasQuestions },
            new { key = "marks", label = $"Assigned marks ({assignedMarks:0.##}) match total marks ({exam.TotalMarks:0.##})", passed = marksMatch },
            new { key = "candidates", label = "At least one candidate enrolled", passed = hasCandidates },
            new { key = "instructions", label = "Candidate instructions provided", passed = hasInstructions }
        };

        var canPublish = !string.IsNullOrWhiteSpace(exam.Title) && hasSchedule && hasQuestions && marksMatch && hasCandidates;
        return (checks, canPublish);
    }
}
