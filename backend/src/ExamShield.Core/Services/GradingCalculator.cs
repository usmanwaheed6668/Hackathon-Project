using ExamShield.Core.Entities;
using ExamShield.Core.Enums;

namespace ExamShield.Core.Services;

public static class GradingCalculator
{
    public static (decimal? AwardedMarks, ScriptQuestionState State) ScoreQuestion(
        AttemptQuestion question,
        IReadOnlyCollection<Guid> selectedOptionIds,
        string? writtenText)
    {
        if (question.Type == QuestionType.Written)
        {
            if (string.IsNullOrWhiteSpace(writtenText))
            {
                return (0m, ScriptQuestionState.Unattempted);
            }
            return (null, ScriptQuestionState.NeedsMarking);
        }

        if (selectedOptionIds.Count == 0)
        {
            return (0m, ScriptQuestionState.Unattempted);
        }

        var correctIds = question.Options
            .Where(o => o.IsCorrect)
            .Select(o => o.Id)
            .ToHashSet();

        if (question.Type == QuestionType.SingleChoice)
        {
            var isCorrect = selectedOptionIds.Count == 1 && correctIds.Contains(selectedOptionIds.First());
            return isCorrect
                ? (question.Marks, ScriptQuestionState.Correct)
                : (0m, ScriptQuestionState.Zero);
        }

        // MultiSelect
        var selectedSet = selectedOptionIds.ToHashSet();
        if (question.ScoringRule == MultiSelectScoring.AllOrNothing)
        {
            var exactMatch = selectedSet.SetEquals(correctIds);
            return exactMatch
                ? (question.Marks, ScriptQuestionState.Correct)
                : (0m, ScriptQuestionState.Zero);
        }

        // PartialWithPenalty: unit = Marks / correctCount; score = max(0, unit * (correctPicked - wrongPicked))
        if (correctIds.Count == 0)
        {
            return (0m, ScriptQuestionState.Zero);
        }

        var correctPicked = selectedSet.Count(id => correctIds.Contains(id));
        var wrongPicked = selectedSet.Count(id => !correctIds.Contains(id));
        var unit = question.Marks / correctIds.Count;
        var rawScore = unit * (correctPicked - wrongPicked);
        var clamped = Math.Clamp(rawScore, 0m, question.Marks);
        var rounded = Math.Round(clamped, 2, MidpointRounding.AwayFromZero);

        if (rounded == 0m) return (0m, ScriptQuestionState.Zero);
        if (rounded >= question.Marks) return (question.Marks, ScriptQuestionState.Correct);
        return (rounded, ScriptQuestionState.Graded);
    }

    public static void RecalculateAttemptTotals(Attempt attempt)
    {
        decimal autoScore = 0m;
        decimal writtenScore = 0m;
        bool hasPendingWritten = false;

        foreach (var q in attempt.AttemptQuestions)
        {
            if (q.Type == QuestionType.Written)
            {
                if (q.AwardedMarks.HasValue)
                {
                    writtenScore += q.AwardedMarks.Value;
                }
                else
                {
                    hasPendingWritten = true;
                }
            }
            else
            {
                autoScore += q.AwardedMarks ?? 0m;
            }
        }

        attempt.AutoScore = autoScore;
        attempt.WrittenScore = writtenScore;
        attempt.TotalScore = autoScore + writtenScore;
        attempt.IsGraded = !hasPendingWritten;
    }

    public static ScriptQuestionState GetQuestionState(AttemptQuestion q)
    {
        if (q.Type == QuestionType.Written)
        {
            if (!q.AwardedMarks.HasValue)
            {
                return string.IsNullOrWhiteSpace(q.Answer?.WrittenText)
                    ? ScriptQuestionState.Unattempted
                    : ScriptQuestionState.NeedsMarking;
            }
            if (q.AwardedMarks.Value == 0m && string.IsNullOrWhiteSpace(q.Answer?.WrittenText))
            {
                return ScriptQuestionState.Unattempted;
            }
            return q.AwardedMarks.Value == 0m ? ScriptQuestionState.Zero : ScriptQuestionState.Graded;
        }

        var hasSel = q.Answer?.Selections?.Count > 0;
        if (!hasSel) return ScriptQuestionState.Unattempted;
        var awarded = q.AwardedMarks ?? 0m;
        if (awarded >= q.Marks) return ScriptQuestionState.Correct;
        if (awarded == 0m) return ScriptQuestionState.Zero;
        return ScriptQuestionState.Graded;
    }
}
