using ExamShield.Core.Entities;
using ExamShield.Core.Enums;

namespace ExamShield.Core.Services;

public static class ExamLifecycleService
{
    public static ExamStatus ComputeStatus(Exam exam, bool hasInProgressRealAttempt, DateTime nowUtc)
    {
        if (!exam.IsPublished) return ExamStatus.Draft;
        if (exam.StartAtUtc.HasValue && nowUtc < exam.StartAtUtc.Value) return ExamStatus.Upcoming;
        if (hasInProgressRealAttempt) return ExamStatus.Ongoing;
        if (exam.EndAtUtc.HasValue && nowUtc < exam.EndAtUtc.Value) return ExamStatus.Ongoing;
        return ExamStatus.Completed;
    }

    public static int ComputeMaxGrantableMinutes(int verifiedOfflineSeconds, int alreadyGrantedMinutes, int policyCapMinutes)
    {
        var earnedMinutes = Math.Min(verifiedOfflineSeconds / 60, policyCapMinutes);
        return Math.Max(0, earnedMinutes - alreadyGrantedMinutes);
    }

    public static bool IsPassed(decimal totalScore, decimal totalMarks, int passPercentage)
    {
        if (totalMarks <= 0m) return false;
        var exactPct = (totalScore / totalMarks) * 100m;
        return exactPct >= passPercentage;
    }

    public static decimal ComputeRoundedPercentage(decimal totalScore, decimal totalMarks)
    {
        if (totalMarks <= 0m) return 0m;
        return Math.Round((totalScore / totalMarks) * 100m, 1, MidpointRounding.AwayFromZero);
    }
}
