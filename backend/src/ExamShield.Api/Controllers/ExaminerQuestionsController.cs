using ExamShield.Api.DTOs;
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
[Route("api/examiner")]
[Authorize(Roles = "Examiner")]
public sealed class ExaminerQuestionsController : ControllerBase
{
    private readonly ExamDbContext _db;
    private readonly ICurrentUserService _currentUser;

    public ExaminerQuestionsController(ExamDbContext db, ICurrentUserService currentUser)
    {
        _db = db;
        _currentUser = currentUser;
    }

    [HttpGet("questions")]
    public async Task<IActionResult> GetQuestions(
        [FromQuery] string? search,
        [FromQuery] Guid? categoryId,
        [FromQuery] Difficulty? difficulty,
        [FromQuery] QuestionType? type,
        [FromQuery] bool mine = false,
        [FromQuery] bool unused = false,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 8,
        CancellationToken ct = default)
    {
        var userId = _currentUser.UserId!.Value;
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 100);

        var activePool = _db.Questions
            .AsNoTracking()
            .Where(q => !q.IsArchived)
            .Include(q => q.Category)
            .Include(q => q.CreatedBy)
            .Include(q => q.Options)
            .Include(q => q.ExamQuestions)
                .ThenInclude(eq => eq.Exam);

        var allActive = await activePool.ToListAsync(ct);

        int UsedCount(Question q) => q.ExamQuestions.Count(eq => !eq.Exam.IsDeleted);

        var stats = new
        {
            total = allActive.Count,
            written = allActive.Count(q => q.Type == QuestionType.Written),
            usedInExams = allActive.Count(q => UsedCount(q) > 0),
            unused = allActive.Count(q => UsedCount(q) == 0)
        };

        var searchLower = search?.Trim().ToLowerInvariant();
        var filtered = allActive.Where(q =>
        {
            if (categoryId.HasValue && q.CategoryId != categoryId.Value) return false;
            if (difficulty.HasValue && q.Difficulty != difficulty.Value) return false;
            if (type.HasValue && q.Type != type.Value) return false;
            if (mine && q.CreatedById != userId) return false;
            if (unused && UsedCount(q) > 0) return false;
            if (!string.IsNullOrEmpty(searchLower) &&
                !q.Text.ToLowerInvariant().Contains(searchLower) &&
                !q.Id.ToString().ToLowerInvariant().Contains(searchLower))
            {
                return false;
            }
            return true;
        })
        .OrderByDescending(q => q.Id)
        .ToList();

        var items = filtered
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(q => new
            {
                id = q.Id,
                type = q.Type.ToString(),
                text = q.Text,
                categoryId = q.CategoryId,
                category = q.Category.Name,
                difficulty = q.Difficulty.ToString(),
                marks = q.DefaultMarks,
                usedInExams = UsedCount(q),
                createdById = q.CreatedById,
                createdByName = q.CreatedBy.FullName,
                canEdit = q.CreatedById == userId,
                optionsCount = q.Options.Count,
                correctCount = q.Options.Count(o => o.IsCorrect)
            })
            .ToList();

        return Ok(new { items, total = filtered.Count, stats, page, pageSize });
    }

    [HttpGet("questions/{id:guid}")]
    public async Task<IActionResult> GetQuestion(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var q = await _db.Questions
            .AsNoTracking()
            .Where(x => x.Id == id && !x.IsArchived)
            .Include(x => x.Category)
            .Include(x => x.CreatedBy)
            .Include(x => x.Options)
            .Include(x => x.ExamQuestions)
                .ThenInclude(eq => eq.Exam)
            .FirstOrDefaultAsync(ct)
            ?? throw new NotFoundAppException("NotFound", "Question not found.");

        return Ok(new
        {
            id = q.Id,
            type = q.Type.ToString(),
            text = q.Text,
            categoryId = q.CategoryId,
            category = q.Category.Name,
            difficulty = q.Difficulty.ToString(),
            marks = q.DefaultMarks,
            usedInExams = q.ExamQuestions.Count(eq => !eq.Exam.IsDeleted),
            createdById = q.CreatedById,
            createdByName = q.CreatedBy.FullName,
            canEdit = q.CreatedById == userId,
            options = q.Options.OrderBy(o => o.Order).Select(o => new
            {
                id = o.Id,
                text = o.Text,
                isCorrect = o.IsCorrect
            }),
            modelAnswer = q.ModelAnswer ?? string.Empty,
            rowVersion = Convert.ToBase64String(q.RowVersion)
        });
    }

    [HttpPost("questions")]
    public async Task<IActionResult> CreateQuestion([FromBody] CreateQuestionRequest req, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var category = await _db.Categories.FirstOrDefaultAsync(c => c.Id == req.CategoryId, ct)
            ?? throw new ValidationAppException("ValidationError", "Invalid category.");

        ValidateQuestionOptions(req.Type, req.Options, req.ModelAnswer);

        var q = new Question
        {
            Id = Guid.NewGuid(),
            Type = req.Type,
            Text = req.Text.Trim(),
            CategoryId = category.Id,
            Difficulty = req.Difficulty,
            DefaultMarks = req.Marks,
            ModelAnswer = req.Type == QuestionType.Written ? req.ModelAnswer?.Trim() : null,
            CreatedById = userId,
            IsArchived = false,
            RowVersion = Guid.NewGuid().ToByteArray()
        };

        if (req.Type != QuestionType.Written && req.Options is not null)
        {
            for (var i = 0; i < req.Options.Count; i++)
            {
                q.Options.Add(new QuestionOption
                {
                    Id = Guid.NewGuid(),
                    QuestionId = q.Id,
                    Text = req.Options[i].Text.Trim(),
                    IsCorrect = req.Options[i].IsCorrect,
                    Order = i + 1
                });
            }
        }

        _db.Questions.Add(q);
        await _db.SaveChangesAsync(ct);

        return await GetQuestion(q.Id, ct);
    }

    [HttpPut("questions/{id:guid}")]
    public async Task<IActionResult> UpdateQuestion(
        Guid id,
        [FromBody] UpdateQuestionRequest req,
        CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var q = await _db.Questions
            .Include(x => x.Options)
            .Include(x => x.ExamQuestions)
                .ThenInclude(eq => eq.Exam)
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsArchived, ct)
            ?? throw new NotFoundAppException("NotFound", "Question not found.");

        if (q.CreatedById != userId)
        {
            throw new ForbiddenAppException("Forbidden", "Only the creator can edit this question.");
        }

        if (!string.IsNullOrEmpty(req.RowVersion))
        {
            var expected = Convert.ToBase64String(q.RowVersion);
            if (!string.Equals(expected, req.RowVersion, StringComparison.Ordinal))
            {
                throw new ConflictAppException("ConcurrencyConflict", "This question was modified by someone else. Reload and try again.");
            }
        }

        var inStartedAttempt = await _db.AttemptQuestions
            .AnyAsync(aq => aq.SourceQuestionId == id && !aq.Attempt.IsSandbox, ct);
        if (inStartedAttempt)
        {
            throw new ConflictAppException("QuestionInUse", "Questions already used in started attempts cannot be edited. Duplicate the question instead.");
        }

        var category = await _db.Categories.FirstOrDefaultAsync(c => c.Id == req.CategoryId, ct)
            ?? throw new ValidationAppException("ValidationError", "Invalid category.");

        ValidateQuestionOptions(req.Type, req.Options, req.ModelAnswer);

        q.Type = req.Type;
        q.Text = req.Text.Trim();
        q.CategoryId = category.Id;
        q.Difficulty = req.Difficulty;
        q.DefaultMarks = req.Marks;
        q.ModelAnswer = req.Type == QuestionType.Written ? req.ModelAnswer?.Trim() : null;
        q.RowVersion = Guid.NewGuid().ToByteArray();

        _db.QuestionOptions.RemoveRange(q.Options);
        q.Options.Clear();

        if (req.Type != QuestionType.Written && req.Options is not null)
        {
            for (var i = 0; i < req.Options.Count; i++)
            {
                _db.QuestionOptions.Add(new QuestionOption
                {
                    Id = Guid.NewGuid(),
                    QuestionId = q.Id,
                    Text = req.Options[i].Text.Trim(),
                    IsCorrect = req.Options[i].IsCorrect,
                    Order = i + 1
                });
            }
        }

        await _db.SaveChangesAsync(ct);
        return await GetQuestion(q.Id, ct);
    }

    [HttpPost("questions/{id:guid}/duplicate")]
    public async Task<IActionResult> DuplicateQuestion(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var source = await _db.Questions
            .AsNoTracking()
            .Include(x => x.Options)
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsArchived, ct)
            ?? throw new NotFoundAppException("NotFound", "Question not found.");

        var copy = new Question
        {
            Id = Guid.NewGuid(),
            Type = source.Type,
            Text = $"{source.Text} (Copy)",
            CategoryId = source.CategoryId,
            Difficulty = source.Difficulty,
            DefaultMarks = source.DefaultMarks,
            ModelAnswer = source.ModelAnswer,
            CreatedById = userId,
            IsArchived = false,
            RowVersion = Guid.NewGuid().ToByteArray()
        };

        foreach (var opt in source.Options.OrderBy(o => o.Order))
        {
            copy.Options.Add(new QuestionOption
            {
                Id = Guid.NewGuid(),
                QuestionId = copy.Id,
                Text = opt.Text,
                IsCorrect = opt.IsCorrect,
                Order = opt.Order
            });
        }

        _db.Questions.Add(copy);
        await _db.SaveChangesAsync(ct);
        return await GetQuestion(copy.Id, ct);
    }

    [HttpPost("questions/{id:guid}/archive")]
    public async Task<IActionResult> ArchiveQuestion(Guid id, CancellationToken ct)
    {
        var userId = _currentUser.UserId!.Value;
        var q = await _db.Questions
            .Include(x => x.ExamQuestions)
                .ThenInclude(eq => eq.Exam)
            .FirstOrDefaultAsync(x => x.Id == id && !x.IsArchived, ct)
            ?? throw new NotFoundAppException("NotFound", "Question not found.");

        if (q.CreatedById != userId)
        {
            throw new ForbiddenAppException("Forbidden", "Only the creator can archive this question.");
        }

        var inActiveExam = q.ExamQuestions.Any(eq => !eq.Exam.IsDeleted);
        if (inActiveExam)
        {
            throw new ConflictAppException("QuestionInUse", "Cannot archive a question assigned to an exam.");
        }

        q.IsArchived = true;
        q.RowVersion = Guid.NewGuid().ToByteArray();
        await _db.SaveChangesAsync(ct);

        return Ok(new { archived = true, id = q.Id });
    }

    [HttpGet("categories")]
    public async Task<IActionResult> GetCategories(CancellationToken ct)
    {
        var categories = await _db.Categories
            .AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new { id = c.Id, name = c.Name })
            .ToListAsync(ct);
        return Ok(categories);
    }

    [HttpPost("categories")]
    public async Task<IActionResult> CreateCategory([FromBody] CreateCategoryRequest req, CancellationToken ct)
    {
        var name = req.Name.Trim();
        var existing = await _db.Categories
            .FirstOrDefaultAsync(c => c.Name.ToLower() == name.ToLower(), ct);
        if (existing is not null)
        {
            return Ok(new { id = existing.Id, name = existing.Name });
        }

        var cat = new Category { Id = Guid.NewGuid(), Name = name };
        _db.Categories.Add(cat);
        await _db.SaveChangesAsync(ct);
        return Ok(new { id = cat.Id, name = cat.Name });
    }

    private static void ValidateQuestionOptions(
        QuestionType type,
        List<ExaminerQuestionOptionInput>? options,
        string? modelAnswer)
    {
        if (type == QuestionType.Written)
        {
            return;
        }

        if (options is null || options.Count < 2 || options.Count > 6)
        {
            throw new ValidationAppException("ValidationError", "Objective questions must have between 2 and 6 options.");
        }

        var correctCount = options.Count(o => o.IsCorrect);
        if (type == QuestionType.SingleChoice && correctCount != 1)
        {
            throw new ValidationAppException("ValidationError", "Single-choice questions must have exactly 1 correct option.");
        }

        if (type == QuestionType.MultiSelect && correctCount < 1)
        {
            throw new ValidationAppException("ValidationError", "Multi-select questions must have at least 1 correct option.");
        }
    }
}
