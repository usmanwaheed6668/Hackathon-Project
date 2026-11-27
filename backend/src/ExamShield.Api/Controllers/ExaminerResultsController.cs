using System.Text;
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
public sealed class ExaminerResultsController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;
    private readonly IVerificationCodeGenerator _codeGen;
    private readonly IPdfReportService _pdf;

    public ExaminerResultsController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider,
        IVerificationCodeGenerator codeGen,
        IPdfReportService pdf)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
        _codeGen = codeGen;
        _pdf = pdf;
    }

    [HttpGet("exams/{examId:guid}/results/summary")]
    public async Task<IActionResult> GetSummary(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.Owner)
            .Include(e => e.Enrollments)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var scripts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == examId && !a.IsSandbox && a.Status != AttemptStatus.InProgress)
            .Include(a => a.User)
            .Include(a => a.AttemptQuestions)
            .Include(a => a.Incidents)
            .ToListAsync(ct);

        var status = ExamLifecycleService.ComputeStatus(exam, false, nowUtc);
        var scored = scripts.Select(s =>
        {
            var pct = exam.TotalMarks > 0 ? (double)(s.TotalScore / exam.TotalMarks * 100m) : 0d;
            return new
            {
                Attempt = s,
                Score = s.TotalScore,
                Pct = pct,
                Passed = ExamLifecycleService.IsPassed(s.TotalScore, exam.TotalMarks, exam.PassPercentage)
            };
        }).ToList();

        var pendingCount = scripts.Count(s => !s.IsGraded);
        var avgPct = scored.Count > 0 ? scored.Average(x => x.Pct) : 0d;
        var avgMarks = scored.Count > 0 ? (double)scored.Average(x => x.Score) : 0d;
        var sortedPct = scored.OrderBy(x => x.Pct).ToList();
        var medianPct = sortedPct.Count == 0
            ? 0d
            : sortedPct.Count % 2 == 1
                ? sortedPct[sortedPct.Count / 2].Pct
                : (sortedPct[sortedPct.Count / 2 - 1].Pct + sortedPct[sortedPct.Count / 2].Pct) / 2d;

        var highest = sortedPct.LastOrDefault();
        var lowest = sortedPct.FirstOrDefault();
        var passCount = scored.Count(x => x.Passed);
        var failCount = scored.Count - passCount;

        var bands = new[]
        {
            new { from = 0, to = 20 },
            new { from = 21, to = 40 },
            new { from = 41, to = 60 },
            new { from = 61, to = 80 },
            new { from = 81, to = 100 }
        }.Select(b => new
        {
            b.from,
            b.to,
            passing = scored.Count(s => s.Passed && s.Pct >= b.from && (b.to == 100 ? s.Pct <= b.to : s.Pct < b.to + 1)),
            failing = scored.Count(s => !s.Passed && s.Pct >= b.from && (b.to == 100 ? s.Pct <= b.to : s.Pct < b.to + 1))
        }).ToList();

        var variance = scored.Count > 0
            ? scored.Average(s => Math.Pow((double)s.Score - avgMarks, 2))
            : 0d;

        var attemptIds = scripts.Select(s => s.Id).ToList();
        var openDisputes = await _db.Disputes
            .AsNoTracking()
            .CountAsync(d => attemptIds.Contains(d.AttemptId) && d.Status == DisputeStatus.Open, ct);

        var writtenQuestions = scripts.SelectMany(s => s.AttemptQuestions).Where(q => q.Type == QuestionType.Written).ToList();
        var objectiveCount = scripts.SelectMany(s => s.AttemptQuestions).Count(q => q.Type != QuestionType.Written);
        var totalSignals = scripts.Sum(s => s.Incidents.Count);
        var attemptsWithSignals = scripts.Count(s => s.Incidents.Count > 0);
        var lastGradedAt = scripts
            .SelectMany(s => s.AttemptQuestions)
            .Where(q => q.GradedAt.HasValue)
            .Max(q => q.GradedAt);

        string? publishBlockReason = scored.Count == 0
            ? "No submitted attempts to publish"
            : pendingCount > 0
                ? $"{pendingCount} script(s) still need written grading"
                : null;

        return Ok(new
        {
            title = exam.Title,
            status = status.ToString(),
            concludedAt = exam.EndAtUtc,
            resultsPublishedAt = exam.ResultsPublishedAt,
            resultsPublished = exam.ResultsPublishedAt is not null,
            disputeWindowHours = exam.DisputeWindowHours,
            canPublish = exam.ResultsPublishedAt is null && publishBlockReason is null,
            canRecall = exam.ResultsPublishedAt is not null && openDisputes == 0,
            publishBlockReason,
            tiles = new
            {
                attempts = scored.Count,
                enrolled = exam.Enrollments.Count,
                averagePercent = Math.Round(avgPct, 1),
                averageMarks = Math.Round(avgMarks, 1),
                totalMarks = exam.TotalMarks,
                medianPercent = Math.Round(medianPct, 1),
                highest = highest is null ? null : new
                {
                    label = highest.Attempt.User.FullName,
                    percent = Math.Round(highest.Pct, 1),
                    marks = highest.Score
                },
                lowest = lowest is null ? null : new
                {
                    label = lowest.Attempt.User.FullName,
                    percent = Math.Round(lowest.Pct, 1),
                    marks = lowest.Score
                },
                passRate = scored.Count > 0 ? Math.Round((double)passCount / scored.Count * 100d, 1) : 0d,
                passCount,
                failCount,
                passPercentage = exam.PassPercentage
            },
            histogram = bands,
            stdDevMarks = Math.Round(Math.Sqrt(variance), 2),
            grading = new
            {
                objectiveAutoGraded = objectiveCount,
                writtenGraded = writtenQuestions.Count(q => q.AwardedMarks.HasValue),
                writtenTotal = writtenQuestions.Count,
                lastGradedBy = exam.Owner.FullName,
                lastGradedAt
            },
            signals = new { total = totalSignals, attemptsWithSignals },
            openDisputes
        });
    }

    [HttpGet("exams/{examId:guid}/results/candidates")]
    public async Task<IActionResult> GetCandidates(
        Guid examId,
        [FromQuery] string? search = null,
        [FromQuery] string filter = "All",
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 10,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 500);

        var exam = await _db.Exams
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var ranked = await BuildRankedCandidatesAsync(exam, ct);

        var q = search?.Trim().ToLowerInvariant();
        var filtered = ranked.Where(r =>
        {
            if (filter == "Passed" && !r.Passed) return false;
            if (filter == "Failed" && r.Passed) return false;
            if (filter == "Flagged" && r.FlagCount == 0) return false;
            if (!string.IsNullOrEmpty(q) &&
                !r.FullName.ToLowerInvariant().Contains(q) &&
                !r.Email.ToLowerInvariant().Contains(q))
                return false;
            return true;
        }).ToList();

        var items = filtered.Skip((page - 1) * pageSize).Take(pageSize).Select(r => new
        {
            attemptId = r.AttemptId,
            fullName = r.FullName,
            email = r.Email,
            score = r.Score,
            totalMarks = r.TotalMarks,
            percentage = r.Percentage,
            passed = r.Passed,
            flagCount = r.FlagCount,
            signals = r.Signals,
            rank = r.Rank,
            percentile = r.Percentile
        }).ToList();

        return Ok(new { items, total = filtered.Count, page, pageSize });
    }

    [HttpGet("exams/{examId:guid}/results/export")]
    public async Task<IActionResult> ExportCsv(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var exam = await _db.Exams
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var ranked = await BuildRankedCandidatesAsync(exam, ct);
        var sb = new StringBuilder();
        sb.AppendLine("Rank,Name,Email,Score,TotalMarks,Percentage,Passed,Flags");

        foreach (var r in ranked)
        {
            var safeName = CsvSanitizer.SanitizeCell(r.FullName).Replace("\"", "\"\"");
            var safeEmail = CsvSanitizer.SanitizeCell(r.Email).Replace("\"", "\"\"");
            sb.AppendLine($"{r.Rank},\"{safeName}\",\"{safeEmail}\",{r.Score},{r.TotalMarks},{r.Percentage},{r.Passed},{r.FlagCount}");
        }

        return File(Encoding.UTF8.GetBytes(sb.ToString()), "text/csv; charset=utf-8", $"results-{examId}.csv");
    }

    [HttpGet("exams/{examId:guid}/results/pdf")]
    public async Task<IActionResult> ExportPdf(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.Enrollments)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var ranked = await BuildRankedCandidatesAsync(exam, ct);
        var avgPct = ranked.Count > 0 ? Math.Round(ranked.Average(r => r.Percentage), 1) : 0m;
        var passRate = ranked.Count > 0 ? Math.Round((decimal)ranked.Count(r => r.Passed) / ranked.Count * 100m, 1) : 0m;

        var rows = ranked
            .Select(r => (r.Rank, r.FullName, r.Email, r.Score, r.TotalMarks, r.Percentage, r.Passed))
            .ToList();

        var pdfBytes = _pdf.GenerateExamSummaryPdf(
            exam.Title,
            exam.EndAtUtc,
            ranked.Count,
            exam.Enrollments.Count,
            avgPct,
            passRate,
            rows);

        return File(pdfBytes, "application/pdf", $"results-{examId}.pdf");
    }

    [HttpPost("exams/{examId:guid}/results/publish")]
    public async Task<IActionResult> PublishResults(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .FirstOrDefaultAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var attempts = await _db.Attempts
            .Where(a => a.ExamId == examId && !a.IsSandbox && a.Status != AttemptStatus.InProgress)
            .Include(a => a.ResultReports)
            .ToListAsync(ct);

        if (attempts.Count == 0)
        {
            throw new ConflictAppException("NoAttempts", "No submitted attempts to publish.");
        }

        var ungraded = attempts.Count(a => !a.IsGraded);
        if (ungraded > 0)
        {
            throw new ConflictAppException("GradingIncomplete", $"{ungraded} script(s) still need written grading.");
        }

        exam.ResultsPublishedAt = nowUtc;
        exam.RowVersion = Guid.NewGuid().ToByteArray();

        foreach (var att in attempts)
        {
            var activeReport = att.ResultReports.FirstOrDefault(r => r.RevokedAt is null);
            if (activeReport is null)
            {
                _db.ResultReports.Add(new ResultReport
                {
                    Id = Guid.NewGuid(),
                    AttemptId = att.Id,
                    VerificationCode = _codeGen.GenerateCode(),
                    Percentage = ExamLifecycleService.ComputeRoundedPercentage(att.TotalScore, exam.TotalMarks),
                    IssuedAt = nowUtc
                });
            }
        }

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = examId,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.ResultsPublished,
            Target = exam.Title,
            Details = $"Published results for {attempts.Count} candidate(s)"
        });

        await _db.SaveChangesAsync(ct);
        return await GetSummary(examId, ct);
    }

    [HttpPost("exams/{examId:guid}/results/recall")]
    public async Task<IActionResult> RecallResults(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .FirstOrDefaultAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var hasDisputes = await _db.Disputes
            .AnyAsync(d => d.Attempt.ExamId == examId, ct);
        if (hasDisputes)
        {
            throw new ConflictAppException("DisputesFiled", "Cannot recall results once disputes have been filed.");
        }

        exam.ResultsPublishedAt = null;
        exam.RowVersion = Guid.NewGuid().ToByteArray();

        var activeReports = await _db.ResultReports
            .Where(r => r.Attempt.ExamId == examId && r.RevokedAt == null)
            .ToListAsync(ct);

        foreach (var report in activeReports)
        {
            report.RevokedAt = nowUtc;
            report.RevokedReason = "Results recalled by examiner";
        }

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = examId,
            At = nowUtc,
            ActorId = userId,
            Action = ExamAuditAction.ResultsRecalled,
            Target = exam.Title,
            Details = $"Recalled results for \"{exam.Title}\""
        });

        await _db.SaveChangesAsync(ct);
        return Ok(new { recalled = true });
    }

    [HttpGet("exams/{examId:guid}/analytics/questions")]
    public async Task<IActionResult> GetQuestionAnalytics(Guid examId, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var exam = await _db.Exams
            .AsNoTracking()
            .Where(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted)
            .Include(e => e.ExamQuestions)
                .ThenInclude(eq => eq.Question)
                    .ThenInclude(q => q.Options)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("Exam not found.");

        var scripts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == examId && !a.IsSandbox && a.Status != AttemptStatus.InProgress)
            .Include(a => a.AttemptQuestions)
                .ThenInclude(aq => aq.Options)
            .Include(a => a.AttemptQuestions)
                .ThenInclude(aq => aq.Answer!)
                    .ThenInclude(ans => ans.Selections)
            .ToListAsync(ct);

        var result = exam.ExamQuestions
            .OrderBy(eq => eq.Order)
            .Select(eq =>
            {
                var attemptsForQ = scripts
                    .Select(s => s.AttemptQuestions.FirstOrDefault(aq => aq.SourceQuestionId == eq.QuestionId))
                    .Where(aq => aq is not null)
                    .Cast<AttemptQuestion>()
                    .ToList();

                var attempted = attemptsForQ.Count(aq =>
                    aq.Answer is not null &&
                    (aq.Type == QuestionType.Written
                        ? !string.IsNullOrWhiteSpace(aq.Answer.WrittenText)
                        : aq.Answer.Selections.Count > 0));

                var skipped = Math.Max(0, scripts.Count - attempted);
                var avgMarks = attemptsForQ.Count > 0
                    ? attemptsForQ.Average(aq => aq.AwardedMarks ?? 0m)
                    : 0m;
                var correctPct = eq.Marks > 0 ? (double)(avgMarks / eq.Marks * 100m) : 0d;

                var observedDifficulty = correctPct >= 75d
                    ? ObservedDifficulty.Easy
                    : correctPct < 40d
                        ? ObservedDifficulty.Hard
                        : ObservedDifficulty.Medium;

                var options = eq.Question.Options.OrderBy(o => o.Order).Select(opt =>
                {
                    var chosenCount = attemptsForQ.Count(aq =>
                    {
                        var selectedIds = aq.Answer?.Selections.Select(s => s.AttemptOptionId).ToHashSet() ?? new HashSet<Guid>();
                        return aq.Options.Any(ao => ao.Text == opt.Text && selectedIds.Contains(ao.Id));
                    });
                    return new
                    {
                        text = opt.Text,
                        isCorrect = opt.IsCorrect,
                        chosenPercent = scripts.Count > 0 ? (int)Math.Round((double)chosenCount / scripts.Count * 100d) : 0
                    };
                }).ToList();

                return new
                {
                    order = eq.Order,
                    questionId = eq.QuestionId,
                    text = eq.Question.Text,
                    type = eq.Question.Type.ToString(),
                    marks = eq.Marks,
                    attempted,
                    skipped,
                    correctPercent = Math.Round(correctPct, 1),
                    averageMarks = Math.Round(avgMarks, 1),
                    observedDifficulty = observedDifficulty.ToString(),
                    options
                };
            })
            .ToList();

        return Ok(result);
    }

    [HttpGet("exams/{examId:guid}/disputes")]
    public async Task<IActionResult> GetDisputes(
        Guid examId,
        [FromQuery] DisputeStatus? status = null,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        var owns = await _db.Exams.AnyAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct);
        if (!owns) throw new NotFoundAppException("Exam not found.");

        var query = _db.Disputes
            .AsNoTracking()
            .Where(d => d.Attempt.ExamId == examId && (!status.HasValue || d.Status == status.Value))
            .Include(d => d.Attempt)
                .ThenInclude(a => a.User)
            .Include(d => d.AttemptQuestion)
            .OrderByDescending(d => d.CreatedAt);

        var items = await query.Select(d => new
        {
            id = d.Id,
            examId = d.Attempt.ExamId,
            attemptId = d.AttemptId,
            attemptQuestionId = d.AttemptQuestionId,
            candidateName = d.Attempt.User.FullName,
            candidateEmail = d.Attempt.User.Email,
            questionOrder = d.AttemptQuestion.Order,
            questionText = d.AttemptQuestion.Text,
            currentMarks = d.AttemptQuestion.AwardedMarks ?? 0m,
            maxMarks = d.AttemptQuestion.Marks,
            category = d.Category.ToString(),
            reason = d.Reason,
            status = d.Status.ToString(),
            resolution = d.Resolution,
            createdAt = d.CreatedAt,
            resolvedAt = d.ResolvedAt
        }).ToListAsync(ct);

        return Ok(items);
    }

    [HttpPost("disputes/{disputeId:guid}/resolve")]
    public async Task<IActionResult> ResolveDispute(
        Guid disputeId,
        [FromBody] ResolveDisputeRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var dispute = await _db.Disputes
            .Include(d => d.Attempt)
                .ThenInclude(a => a.Exam)
            .Include(d => d.Attempt)
                .ThenInclude(a => a.AttemptQuestions)
            .Include(d => d.Attempt)
                .ThenInclude(a => a.ResultReports)
            .Include(d => d.AttemptQuestion)
            .FirstOrDefaultAsync(d => d.Id == disputeId && d.Attempt.Exam.OwnerId == userId, ct)
            ?? throw new NotFoundAppException("Dispute not found.");

        if (dispute.Status != DisputeStatus.Open)
        {
            throw new ConflictAppException("AlreadyResolved", "This dispute has already been resolved.");
        }

        if (string.Equals(req.Decision, "Accept", StringComparison.OrdinalIgnoreCase))
        {
            if (req.VoidForAll)
            {
                dispute.Status = DisputeStatus.Accepted;
                dispute.Resolution = req.Resolution.Trim();
                dispute.ResolvedAt = nowUtc;
                dispute.ResolvedById = userId;

                var sourceQuestionId = dispute.AttemptQuestion.SourceQuestionId;
                var examAttempts = await _db.Attempts
                    .Where(a => a.ExamId == dispute.Attempt.ExamId && !a.IsSandbox)
                    .Include(a => a.AttemptQuestions)
                    .Include(a => a.ResultReports)
                    .ToListAsync(ct);

                foreach (var att in examAttempts)
                {
                    var aq = att.AttemptQuestions.FirstOrDefault(q => q.SourceQuestionId == sourceQuestionId);
                    if (aq is null) continue;

                    var oldMarks = aq.AwardedMarks ?? 0m;
                    aq.IsVoided = true;
                    aq.AwardedMarks = aq.Marks;
                    aq.GradedById = userId;
                    aq.GradedAt = nowUtc;

                    _db.ScoreHistories.Add(new ScoreHistory
                    {
                        Id = Guid.NewGuid(),
                        AttemptId = att.Id,
                        AttemptQuestionId = aq.Id,
                        OldMarks = oldMarks,
                        NewMarks = aq.Marks,
                        Reason = $"Question voided via dispute: {req.Resolution.Trim()}",
                        ChangedById = userId,
                        ChangedAt = nowUtc,
                        AfterPublication = true
                    });

                    GradingCalculator.RecalculateAttemptTotals(att);
                    var activeReport = att.ResultReports.FirstOrDefault(r => r.RevokedAt is null);
                    if (activeReport is not null)
                    {
                        activeReport.Percentage = ExamLifecycleService.ComputeRoundedPercentage(
                            att.TotalScore, dispute.Attempt.Exam.TotalMarks);
                    }
                }
            }
            else
            {
                if (!req.NewMarks.HasValue || req.NewMarks.Value < 0m || req.NewMarks.Value > dispute.AttemptQuestion.Marks ||
                    req.NewMarks.Value == (dispute.AttemptQuestion.AwardedMarks ?? 0m))
                {
                    throw new ValidationAppException("ValidationError", "New marks must be valid, within range, and differ from current marks.");
                }

                var oldMarks = dispute.AttemptQuestion.AwardedMarks ?? 0m;
                dispute.AttemptQuestion.AwardedMarks = req.NewMarks.Value;
                dispute.AttemptQuestion.GradedById = userId;
                dispute.AttemptQuestion.GradedAt = nowUtc;

                _db.ScoreHistories.Add(new ScoreHistory
                {
                    Id = Guid.NewGuid(),
                    AttemptId = dispute.AttemptId,
                    AttemptQuestionId = dispute.AttemptQuestionId,
                    OldMarks = oldMarks,
                    NewMarks = req.NewMarks.Value,
                    Reason = $"Dispute accepted: {req.Resolution.Trim()}",
                    ChangedById = userId,
                    ChangedAt = nowUtc,
                    AfterPublication = true
                });

                GradingCalculator.RecalculateAttemptTotals(dispute.Attempt);
                var activeReport = dispute.Attempt.ResultReports.FirstOrDefault(r => r.RevokedAt is null);
                if (activeReport is not null)
                {
                    activeReport.Percentage = ExamLifecycleService.ComputeRoundedPercentage(
                        dispute.Attempt.TotalScore, dispute.Attempt.Exam.TotalMarks);
                }

                dispute.Status = DisputeStatus.Accepted;
                dispute.Resolution = req.Resolution.Trim();
                dispute.ResolvedAt = nowUtc;
                dispute.ResolvedById = userId;
            }
        }
        else if (string.Equals(req.Decision, "Reject", StringComparison.OrdinalIgnoreCase))
        {
            dispute.Status = DisputeStatus.Rejected;
            dispute.Resolution = req.Resolution.Trim();
            dispute.ResolvedAt = nowUtc;
            dispute.ResolvedById = userId;
        }
        else
        {
            throw new ValidationAppException("ValidationError", "Decision must be 'Accept' or 'Reject'.");
        }

        _db.ExamAuditLogs.Add(new ExamAuditLog
        {
            Id = Guid.NewGuid(),
            ExamId = dispute.Attempt.ExamId,
            At = nowUtc,
            ActorId = userId,
            Action = dispute.Status == DisputeStatus.Accepted
                ? (req.VoidForAll ? ExamAuditAction.QuestionVoided : ExamAuditAction.DisputeAccepted)
                : ExamAuditAction.DisputeRejected,
            Target = dispute.Id.ToString(),
            Details = $"Dispute {dispute.Status} (voidForAll={req.VoidForAll}): {dispute.Resolution}"
        });

        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            id = dispute.Id,
            status = dispute.Status.ToString(),
            resolution = dispute.Resolution,
            resolvedAt = dispute.ResolvedAt
        });
    }

    private async Task<List<RankedCandidateRow>> BuildRankedCandidatesAsync(Exam exam, CancellationToken ct)
    {
        var scripts = await _db.Attempts
            .AsNoTracking()
            .Where(a => a.ExamId == exam.Id && !a.IsSandbox && a.Status != AttemptStatus.InProgress)
            .Include(a => a.User)
            .Include(a => a.Incidents)
            .ToListAsync(ct);

        var sorted = scripts
            .Select(s =>
            {
                var pct = ExamLifecycleService.ComputeRoundedPercentage(s.TotalScore, exam.TotalMarks);
                var passed = ExamLifecycleService.IsPassed(s.TotalScore, exam.TotalMarks, exam.PassPercentage);
                var signals = s.Incidents
                    .GroupBy(i => i.Type)
                    .Select(g => new { type = g.Key.ToString(), count = g.Count() })
                    .ToArray<object>();

                return new
                {
                    s.Id,
                    s.User.FullName,
                    s.User.Email,
                    s.TotalScore,
                    exam.TotalMarks,
                    Pct = pct,
                    Passed = passed,
                    FlagCount = s.Incidents.Count,
                    Signals = signals
                };
            })
            .OrderByDescending(x => x.TotalScore)
            .ThenBy(x => x.FullName)
            .ToList();

        return sorted.Select((item, idx) => new RankedCandidateRow(
            item.Id,
            item.FullName,
            item.Email,
            item.TotalScore,
            item.TotalMarks,
            item.Pct,
            item.Passed,
            item.FlagCount,
            item.Signals,
            idx + 1,
            sorted.Count > 1 ? (int)Math.Round((double)(sorted.Count - 1 - idx) / (sorted.Count - 1) * 100d) : 100
        )).ToList();
    }

    private sealed record RankedCandidateRow(
        Guid AttemptId,
        string FullName,
        string Email,
        decimal Score,
        decimal TotalMarks,
        decimal Percentage,
        bool Passed,
        int FlagCount,
        object[] Signals,
        int Rank,
        int Percentile);
}
