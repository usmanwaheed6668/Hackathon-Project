using ExamShield.Core.Enums;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace ExamShield.Infrastructure.Services;

public sealed class AttemptExpiryWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<AttemptExpiryWorker> _logger;
    private readonly int _graceSeconds;

    public AttemptExpiryWorker(
        IServiceScopeFactory scopeFactory,
        TimeProvider timeProvider,
        IConfiguration config,
        ILogger<AttemptExpiryWorker> logger)
    {
        _scopeFactory = scopeFactory;
        _timeProvider = timeProvider;
        _logger = logger;
        _graceSeconds = config.GetValue<int?>("Exam:GraceSeconds") ?? 10;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await FinalizeExpiredAttemptsAsync(stoppingToken);
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                _logger.LogError(ex, "Error in AttemptExpiryWorker");
            }

            await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
        }
    }

    public async Task FinalizeExpiredAttemptsAsync(CancellationToken ct)
    {
        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ExamDbContext>();
        var cutoff = _timeProvider.GetUtcNow().UtcDateTime.AddSeconds(-_graceSeconds);

        var expiredIds = await db.Attempts
            .Where(a => a.Status == AttemptStatus.InProgress && a.Deadline < cutoff)
            .Select(a => a.Id)
            .ToListAsync(ct);

        if (expiredIds.Count == 0) return;

        foreach (var id in expiredIds)
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var attempt = await db.Attempts
                .Include(a => a.AttemptQuestions)
                    .ThenInclude(q => q.Options)
                .Include(a => a.AttemptQuestions)
                    .ThenInclude(q => q.Answer!)
                        .ThenInclude(ans => ans.Selections)
                .FirstOrDefaultAsync(a => a.Id == id && a.Status == AttemptStatus.InProgress, ct);

            if (attempt is null)
            {
                await tx.RollbackAsync(ct);
                continue;
            }

            attempt.Status = AttemptStatus.AutoSubmitted;
            attempt.SubmittedAt = attempt.Deadline;

            foreach (var q in attempt.AttemptQuestions)
            {
                var selectedIds = q.Answer?.Selections.Select(s => s.AttemptOptionId).ToList() ?? [];
                var (awarded, _) = GradingCalculator.ScoreQuestion(q, selectedIds, q.Answer?.WrittenText);
                q.AwardedMarks = awarded;
            }

            GradingCalculator.RecalculateAttemptTotals(attempt);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
    }
}
