using System.Globalization;
using System.Text;
using CsvHelper;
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
[Route("api/examiner/import")]
[Authorize(Roles = "Examiner")]
public sealed class ExaminerImportController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly TimeProvider _timeProvider;

    public ExaminerImportController(
        ExamDbContext db,
        ICurrentUserService currentUser,
        TimeProvider timeProvider)
    {
        _db = db;
        _currentUser = currentUser;
        _timeProvider = timeProvider;
    }

    [HttpGet("templates/{name}")]
    public IActionResult DownloadTemplate(string name)
    {
        if (string.Equals(name, "questions-template.csv", StringComparison.OrdinalIgnoreCase))
        {
            const string csv = "type,category,difficulty,marks,text,option1,option2,option3,option4,correctOptions,modelAnswer\n" +
                               "SingleChoice,Database Systems,Medium,2,Which normal form removes transitive dependency?,1NF,2NF,3NF,BCNF,3,\n" +
                               "MultiSelect,Operating Systems,Hard,4,Which are IPC mechanisms?,Pipes,Shared Memory,Registers,Message Queues,1|2|4,\n" +
                               "Written,Security,Medium,5,Explain why JWTs should remain short-lived.,,,,,,Short-lived access tokens limit exposure if stolen.\n";
            return File(Encoding.UTF8.GetBytes(csv), "text/csv; charset=utf-8", "questions-template.csv");
        }

        if (string.Equals(name, "candidates-template.csv", StringComparison.OrdinalIgnoreCase))
        {
            const string csv = "email\nayesha.candidate@examshield.edu\nzain.candidate@examshield.edu\n";
            return File(Encoding.UTF8.GetBytes(csv), "text/csv; charset=utf-8", "candidates-template.csv");
        }

        throw new NotFoundAppException("NotFound", "Template not found.");
    }

    [HttpPost("questions")]
    public async Task<IActionResult> ImportQuestions(
        IFormFile? file,
        [FromQuery] bool dryRun = true,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        if (file is null || file.Length == 0)
        {
            throw new ValidationAppException("ValidationError", "Upload a non-empty CSV file.");
        }

        var categories = await _db.Categories.ToListAsync(ct);
        var errors = new List<object>();
        var parsed = new List<Question>();

        using var reader = new StreamReader(file.OpenReadStream());
        using var csv = new CsvReader(reader, CultureInfo.InvariantCulture);

        if (!await csv.ReadAsync() || !csv.ReadHeader())
        {
            throw new ValidationAppException("ValidationError", "CSV file is missing a header row.");
        }

        var rowIndex = 1;
        while (await csv.ReadAsync())
        {
            rowIndex++;
            var typeStr = csv.GetField("type")?.Trim() ?? string.Empty;
            var categoryName = csv.GetField("category")?.Trim() ?? string.Empty;
            var diffStr = csv.GetField("difficulty")?.Trim() ?? "Medium";
            var marksStr = csv.GetField("marks")?.Trim() ?? "1";
            var text = csv.GetField("text")?.Trim() ?? string.Empty;
            var modelAnswer = csv.TryGetField("modelAnswer", out string? ma) ? ma?.Trim() : null;

            if (!Enum.TryParse<QuestionType>(typeStr, true, out var qType))
            {
                errors.Add(new { row = rowIndex, field = "type", message = $"Invalid question type '{typeStr}'." });
                continue;
            }
            if (!Enum.TryParse<Difficulty>(diffStr, true, out var diff))
            {
                errors.Add(new { row = rowIndex, field = "difficulty", message = $"Invalid difficulty '{diffStr}'." });
                continue;
            }
            if (!decimal.TryParse(marksStr, NumberStyles.Number, CultureInfo.InvariantCulture, out var marks) || marks < 0.5m || marks > 100m)
            {
                errors.Add(new { row = rowIndex, field = "marks", message = "Marks must be between 0.5 and 100." });
                continue;
            }
            if (string.IsNullOrWhiteSpace(text))
            {
                errors.Add(new { row = rowIndex, field = "text", message = "Question text is required." });
                continue;
            }

            var cat = categories.FirstOrDefault(c => c.Name.Equals(categoryName, StringComparison.OrdinalIgnoreCase));
            if (cat is null)
            {
                if (string.IsNullOrWhiteSpace(categoryName))
                {
                    errors.Add(new { row = rowIndex, field = "category", message = "Category is required." });
                    continue;
                }
                cat = new Category { Id = Guid.NewGuid(), Name = categoryName };
                categories.Add(cat);
                if (!dryRun) _db.Categories.Add(cat);
            }

            var q = new Question
            {
                Id = Guid.NewGuid(),
                Type = qType,
                Text = text,
                CategoryId = cat.Id,
                Difficulty = diff,
                DefaultMarks = marks,
                ModelAnswer = qType == QuestionType.Written ? modelAnswer : null,
                CreatedById = userId,
                IsArchived = false,
                RowVersion = Guid.NewGuid().ToByteArray()
            };

            if (qType != QuestionType.Written)
            {
                var optionTexts = new List<string>();
                for (var i = 1; i <= 6; i++)
                {
                    if (csv.TryGetField($"option{i}", out string? optVal) && !string.IsNullOrWhiteSpace(optVal))
                    {
                        optionTexts.Add(optVal.Trim());
                    }
                }

                if (optionTexts.Count < 2)
                {
                    errors.Add(new { row = rowIndex, field = "options", message = "Objective questions require at least 2 options." });
                    continue;
                }

                var correctRaw = csv.TryGetField("correctOptions", out string? co) ? co ?? string.Empty : string.Empty;
                var correctIndices = correctRaw
                    .Split(new[] { '|', ',', ';' }, StringSplitOptions.RemoveEmptyEntries)
                    .Select(s => int.TryParse(s.Trim(), out var idx) ? idx : -1)
                    .Where(idx => idx >= 1 && idx <= optionTexts.Count)
                    .ToHashSet();

                if (qType == QuestionType.SingleChoice && correctIndices.Count != 1)
                {
                    errors.Add(new { row = rowIndex, field = "correctOptions", message = "SingleChoice requires exactly 1 valid 1-based correct option index." });
                    continue;
                }
                if (qType == QuestionType.MultiSelect && correctIndices.Count < 1)
                {
                    errors.Add(new { row = rowIndex, field = "correctOptions", message = "MultiSelect requires at least 1 valid 1-based correct option index." });
                    continue;
                }

                for (var i = 0; i < optionTexts.Count; i++)
                {
                    q.Options.Add(new QuestionOption
                    {
                        Id = Guid.NewGuid(),
                        QuestionId = q.Id,
                        Text = optionTexts[i],
                        IsCorrect = correctIndices.Contains(i + 1),
                        Order = i + 1
                    });
                }
            }

            parsed.Add(q);
        }

        if (!dryRun && parsed.Count > 0 && errors.Count == 0)
        {
            _db.Questions.AddRange(parsed);
            await _db.SaveChangesAsync(ct);
        }

        return Ok(new
        {
            dryRun,
            validCount = parsed.Count,
            errorCount = errors.Count,
            importedCount = (!dryRun && errors.Count == 0) ? parsed.Count : 0,
            errors
        });
    }

    [HttpPost("candidates")]
    public async Task<IActionResult> ImportCandidates(
        IFormFile? file,
        [FromQuery] Guid examId,
        [FromQuery] bool dryRun = true,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        var nowUtc = _timeProvider.GetUtcNow().UtcDateTime;

        var exam = await _db.Exams
            .Include(e => e.Enrollments)
            .FirstOrDefaultAsync(e => e.Id == examId && e.OwnerId == userId && !e.IsDeleted, ct)
            ?? throw new NotFoundAppException("NotFound", "Exam not found.");

        if (file is null || file.Length == 0)
        {
            throw new ValidationAppException("ValidationError", "Upload a non-empty CSV file.");
        }

        var emails = new List<string>();
        using var reader = new StreamReader(file.OpenReadStream());
        using var csv = new CsvReader(reader, CultureInfo.InvariantCulture);

        if (!await csv.ReadAsync() || !csv.ReadHeader())
        {
            throw new ValidationAppException("ValidationError", "CSV file is missing a header row.");
        }

        while (await csv.ReadAsync())
        {
            var email = csv.GetField("email")?.Trim().ToLowerInvariant();
            if (!string.IsNullOrWhiteSpace(email)) emails.Add(email);
        }

        var distinct = emails.Distinct().ToList();
        var users = await _db.Users
            .Where(u => distinct.Contains(u.Email.ToLower()) && u.Role == Role.Candidate && u.IsActive)
            .ToDictionaryAsync(u => u.Email.ToLower(), u => u, ct);

        var existingIds = exam.Enrollments.Select(e => e.CandidateId).ToHashSet();
        var toEnroll = new List<User>();
        var alreadyEnrolled = 0;
        var errors = new List<object>();

        for (var i = 0; i < distinct.Count; i++)
        {
            var email = distinct[i];
            if (!users.TryGetValue(email, out var u))
            {
                errors.Add(new { row = i + 2, email, message = "Active candidate account not found." });
            }
            else if (existingIds.Contains(u.Id))
            {
                alreadyEnrolled++;
            }
            else
            {
                toEnroll.Add(u);
            }
        }

        if (!dryRun && toEnroll.Count > 0)
        {
            foreach (var u in toEnroll)
            {
                _db.Enrollments.Add(new Enrollment
                {
                    Id = Guid.NewGuid(),
                    ExamId = examId,
                    CandidateId = u.Id,
                    EnrolledAt = nowUtc
                });
            }

            _db.ExamAuditLogs.Add(new ExamAuditLog
            {
                Id = Guid.NewGuid(),
                ExamId = examId,
                At = nowUtc,
                ActorId = userId,
                Action = ExamAuditAction.CandidatesEnrolled,
                Target = exam.Title,
                Details = $"Bulk enrolled {toEnroll.Count} candidate(s)"
            });

            await _db.SaveChangesAsync(ct);
        }

        return Ok(new
        {
            dryRun,
            validCount = toEnroll.Count,
            alreadyEnrolled,
            errorCount = errors.Count,
            enrolledCount = dryRun ? 0 : toEnroll.Count,
            errors
        });
    }
}
