using ExamShield.Core.Entities;
using ExamShield.Core.Enums;
using ExamShield.Core.Services;
using Xunit;

namespace ExamShield.Tests;

public class GradingAndLifecycleUnitTests
{
    [Fact]
    public void SingleChoice_ScoresFullOrZero()
    {
        var opt1 = new AttemptOption { Id = Guid.NewGuid(), Text = "A", IsCorrect = true };
        var opt2 = new AttemptOption { Id = Guid.NewGuid(), Text = "B", IsCorrect = false };
        var q = new AttemptQuestion
        {
            Id = Guid.NewGuid(),
            Type = QuestionType.SingleChoice,
            Marks = 2m,
            Options = new List<AttemptOption> { opt1, opt2 }
        };

        var (right, s1) = GradingCalculator.ScoreQuestion(q, new[] { opt1.Id }, null);
        Assert.Equal(2m, right);
        Assert.Equal(ScriptQuestionState.Correct, s1);

        var (wrong, s2) = GradingCalculator.ScoreQuestion(q, new[] { opt2.Id }, null);
        Assert.Equal(0m, wrong);
        Assert.Equal(ScriptQuestionState.Zero, s2);
    }

    [Fact]
    public void MultiSelect_PartialWithPenalty_FloorsAtZero()
    {
        var c1 = new AttemptOption { Id = Guid.NewGuid(), Text = "C1", IsCorrect = true };
        var c2 = new AttemptOption { Id = Guid.NewGuid(), Text = "C2", IsCorrect = true };
        var w1 = new AttemptOption { Id = Guid.NewGuid(), Text = "W1", IsCorrect = false };
        var w2 = new AttemptOption { Id = Guid.NewGuid(), Text = "W2", IsCorrect = false };

        var q = new AttemptQuestion
        {
            Id = Guid.NewGuid(),
            Type = QuestionType.MultiSelect,
            Marks = 4m,
            ScoringRule = MultiSelectScoring.PartialWithPenalty,
            Options = new List<AttemptOption> { c1, c2, w1, w2 }
        };

        // 1 right, 0 wrong -> 2.0
        var (partial, _) = GradingCalculator.ScoreQuestion(q, new[] { c1.Id }, null);
        Assert.Equal(2m, partial);

        // 0 right, 2 wrong -> floored at 0
        var (floored, _) = GradingCalculator.ScoreQuestion(q, new[] { w1.Id, w2.Id }, null);
        Assert.Equal(0m, floored);

        // 2 right, 1 wrong -> 4*(2/2 - 1/2) = 2.0
        var (mixed, _) = GradingCalculator.ScoreQuestion(q, new[] { c1.Id, c2.Id, w1.Id }, null);
        Assert.Equal(2m, mixed);
    }

    [Fact]
    public void MultiSelect_AllOrNothing_RequiresExactSet()
    {
        var c1 = new AttemptOption { Id = Guid.NewGuid(), Text = "C1", IsCorrect = true };
        var c2 = new AttemptOption { Id = Guid.NewGuid(), Text = "C2", IsCorrect = true };
        var w1 = new AttemptOption { Id = Guid.NewGuid(), Text = "W1", IsCorrect = false };

        var q = new AttemptQuestion
        {
            Id = Guid.NewGuid(),
            Type = QuestionType.MultiSelect,
            Marks = 4m,
            ScoringRule = MultiSelectScoring.AllOrNothing,
            Options = new List<AttemptOption> { c1, c2, w1 }
        };

        var (partial, _) = GradingCalculator.ScoreQuestion(q, new[] { c1.Id }, null);
        Assert.Equal(0m, partial);

        var (exact, _) = GradingCalculator.ScoreQuestion(q, new[] { c1.Id, c2.Id }, null);
        Assert.Equal(4m, exact);
    }

    [Fact]
    public void ExamLifecycle_TimeGrantCap_RespectsVerifiedOfflineAndPolicyCap()
    {
        Assert.Equal(0, ExamLifecycleService.ComputeMaxGrantableMinutes(50, 0, 60));
        Assert.Equal(3, ExamLifecycleService.ComputeMaxGrantableMinutes(210, 0, 60));
        Assert.Equal(1, ExamLifecycleService.ComputeMaxGrantableMinutes(210, 2, 60));
        Assert.Equal(5, ExamLifecycleService.ComputeMaxGrantableMinutes(7200, 55, 60));
    }

    [Theory]
    [InlineData("=CMD()", "'=CMD()")]
    [InlineData("+1+1", "'+1+1")]
    [InlineData("-1+1", "'-1+1")]
    [InlineData("@SUM(A1)", "'@SUM(A1)")]
    [InlineData("\tmalicious", "'\tmalicious")]
    [InlineData("Normal Name", "Normal Name")]
    public void CsvSanitizer_EscapesFormulaPrefixes(string input, string expected)
    {
        Assert.Equal(expected, CsvSanitizer.SanitizeCell(input));
    }
}
