using ExamShield.Core.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace ExamShield.Infrastructure.Persistence.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> b)
    {
        b.ToTable("Users");
        b.HasKey(x => x.Id);
        b.Property(x => x.FullName).IsRequired().HasMaxLength(100);
        b.Property(x => x.Email).IsRequired().HasMaxLength(254);
        b.Property(x => x.NormalizedEmail).IsRequired().HasMaxLength(254);
        b.HasIndex(x => x.NormalizedEmail).IsUnique();
        b.Property(x => x.Role).HasConversion<string>().HasMaxLength(20).IsRequired();
        b.Property(x => x.PasswordHash).IsRequired().HasMaxLength(512);
        b.Property(x => x.SecurityStamp).IsRequired().HasMaxLength(64);
        b.HasIndex(x => new { x.Role, x.IsActive });

        b.HasOne(x => x.Preference)
            .WithOne(x => x.User)
            .HasForeignKey<UserPreference>(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> b)
    {
        b.ToTable("RefreshTokens");
        b.HasKey(x => x.Id);
        b.Property(x => x.TokenHash).IsRequired().HasMaxLength(128);
        b.HasIndex(x => x.TokenHash).IsUnique();
        b.HasIndex(x => new { x.UserId, x.FamilyId });
        b.HasOne(x => x.User)
            .WithMany(x => x.RefreshTokens)
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class UserPreferenceConfiguration : IEntityTypeConfiguration<UserPreference>
{
    public void Configure(EntityTypeBuilder<UserPreference> b)
    {
        b.ToTable("UserPreferences");
        b.HasKey(x => x.UserId);
        b.Property(x => x.Theme).HasConversion<string>().HasMaxLength(16);
        b.Property(x => x.FontSize).HasConversion<string>().HasMaxLength(8);
        b.Property(x => x.Layout).HasConversion<string>().HasMaxLength(24);
        b.Property(x => x.GradingLayout).HasConversion<string>().HasMaxLength(24);
    }
}

public class CategoryConfiguration : IEntityTypeConfiguration<Category>
{
    public void Configure(EntityTypeBuilder<Category> b)
    {
        b.ToTable("Categories");
        b.HasKey(x => x.Id);
        b.Property(x => x.Name).IsRequired().HasMaxLength(100);
        b.HasIndex(x => x.Name).IsUnique();
    }
}

public class QuestionConfiguration : IEntityTypeConfiguration<Question>
{
    public void Configure(EntityTypeBuilder<Question> b)
    {
        b.ToTable("Questions");
        b.HasKey(x => x.Id);
        b.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.Difficulty).HasConversion<string>().HasMaxLength(16);
        b.Property(x => x.Text).IsRequired().HasMaxLength(2000);
        b.Property(x => x.ModelAnswer).HasMaxLength(4000);
        b.HasIndex(x => new { x.CategoryId, x.Difficulty, x.Type, x.IsArchived });

        b.HasOne(x => x.Category)
            .WithMany(x => x.Questions)
            .HasForeignKey(x => x.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.CreatedBy)
            .WithMany()
            .HasForeignKey(x => x.CreatedById)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class QuestionOptionConfiguration : IEntityTypeConfiguration<QuestionOption>
{
    public void Configure(EntityTypeBuilder<QuestionOption> b)
    {
        b.ToTable("QuestionOptions");
        b.HasKey(x => x.Id);
        b.Property(x => x.Text).IsRequired().HasMaxLength(1000);
        b.HasIndex(x => new { x.QuestionId, x.Order });
        b.HasOne(x => x.Question)
            .WithMany(x => x.Options)
            .HasForeignKey(x => x.QuestionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class ExamConfiguration : IEntityTypeConfiguration<Exam>
{
    public void Configure(EntityTypeBuilder<Exam> b)
    {
        b.ToTable("Exams", t =>
        {
            t.HasCheckConstraint("CK_Exams_Dates", "EndAtUtc IS NULL OR StartAtUtc IS NULL OR EndAtUtc > StartAtUtc");
            t.HasCheckConstraint("CK_Exams_PassPct", "PassPercentage >= 0 AND PassPercentage <= 100");
        });
        b.HasKey(x => x.Id);
        b.Property(x => x.Title).IsRequired().HasMaxLength(200);
        b.Property(x => x.Instructions).IsRequired().HasMaxLength(4000);
        b.Property(x => x.MultiSelectScoring).HasConversion<string>().HasMaxLength(32);
        b.HasIndex(x => new { x.OwnerId, x.IsDeleted, x.IsPublished });

        b.HasOne(x => x.Owner)
            .WithMany()
            .HasForeignKey(x => x.OwnerId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class ExamQuestionConfiguration : IEntityTypeConfiguration<ExamQuestion>
{
    public void Configure(EntityTypeBuilder<ExamQuestion> b)
    {
        b.ToTable("ExamQuestions", t =>
        {
            t.HasCheckConstraint("CK_ExamQuestions_Marks", "Marks > 0");
        });
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.ExamId, x.QuestionId }).IsUnique();
        b.HasIndex(x => new { x.ExamId, x.Order });

        b.HasOne(x => x.Exam)
            .WithMany(x => x.ExamQuestions)
            .HasForeignKey(x => x.ExamId)
            .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.Question)
            .WithMany(x => x.ExamQuestions)
            .HasForeignKey(x => x.QuestionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class EnrollmentConfiguration : IEntityTypeConfiguration<Enrollment>
{
    public void Configure(EntityTypeBuilder<Enrollment> b)
    {
        b.ToTable("Enrollments");
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.ExamId, x.CandidateId }).IsUnique();
        b.HasIndex(x => x.CandidateId);

        b.HasOne(x => x.Exam)
            .WithMany(x => x.Enrollments)
            .HasForeignKey(x => x.ExamId)
            .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.Candidate)
            .WithMany()
            .HasForeignKey(x => x.CandidateId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AttemptConfiguration : IEntityTypeConfiguration<Attempt>
{
    public void Configure(EntityTypeBuilder<Attempt> b)
    {
        b.ToTable("Attempts");
        b.HasKey(x => x.Id);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.LastDeviceId).HasMaxLength(128);
        b.HasIndex(x => new { x.ExamId, x.UserId })
            .IsUnique()
            .HasFilter("IsSandbox = 0");
        b.HasIndex(x => new { x.Status, x.Deadline });

        b.HasOne(x => x.Exam)
            .WithMany(x => x.Attempts)
            .HasForeignKey(x => x.ExamId)
            .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.User)
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AttemptQuestionConfiguration : IEntityTypeConfiguration<AttemptQuestion>
{
    public void Configure(EntityTypeBuilder<AttemptQuestion> b)
    {
        b.ToTable("AttemptQuestions");
        b.HasKey(x => x.Id);
        b.Property(x => x.Type).HasConversion<string>().HasMaxLength(20);
        b.Property(x => x.ScoringRule).HasConversion<string>().HasMaxLength(32);
        b.Property(x => x.Text).IsRequired().HasMaxLength(2000);
        b.Property(x => x.ModelAnswer).HasMaxLength(4000);
        b.Property(x => x.Feedback).HasMaxLength(1000);
        b.HasIndex(x => new { x.AttemptId, x.Order });

        b.HasOne(x => x.Attempt)
            .WithMany(x => x.AttemptQuestions)
            .HasForeignKey(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AttemptOptionConfiguration : IEntityTypeConfiguration<AttemptOption>
{
    public void Configure(EntityTypeBuilder<AttemptOption> b)
    {
        b.ToTable("AttemptOptions");
        b.HasKey(x => x.Id);
        b.Property(x => x.Text).IsRequired().HasMaxLength(1000);
        b.HasIndex(x => new { x.AttemptQuestionId, x.Order });

        b.HasOne(x => x.AttemptQuestion)
            .WithMany(x => x.Options)
            .HasForeignKey(x => x.AttemptQuestionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AnswerConfiguration : IEntityTypeConfiguration<Answer>
{
    public void Configure(EntityTypeBuilder<Answer> b)
    {
        b.ToTable("Answers");
        b.HasKey(x => x.Id);
        b.Property(x => x.WrittenText).HasMaxLength(20000);
        b.HasIndex(x => x.AttemptQuestionId).IsUnique();

        b.HasOne(x => x.AttemptQuestion)
            .WithOne(x => x.Answer)
            .HasForeignKey<Answer>(x => x.AttemptQuestionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AnswerSelectionConfiguration : IEntityTypeConfiguration<AnswerSelection>
{
    public void Configure(EntityTypeBuilder<AnswerSelection> b)
    {
        b.ToTable("AnswerSelections");
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.AnswerId, x.AttemptOptionId }).IsUnique();

        b.HasOne(x => x.Answer)
            .WithMany(x => x.Selections)
            .HasForeignKey(x => x.AnswerId)
            .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.AttemptOption)
            .WithMany()
            .HasForeignKey(x => x.AttemptOptionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class ScratchpadConfiguration : IEntityTypeConfiguration<Scratchpad>
{
    public void Configure(EntityTypeBuilder<Scratchpad> b)
    {
        b.ToTable("Scratchpads");
        b.HasKey(x => x.Id);
        b.Property(x => x.Content).HasMaxLength(20000);
        b.HasIndex(x => x.AttemptId).IsUnique();

        b.HasOne(x => x.Attempt)
            .WithOne(x => x.Scratchpad)
            .HasForeignKey<Scratchpad>(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class IncidentConfiguration : IEntityTypeConfiguration<Incident>
{
    public void Configure(EntityTypeBuilder<Incident> b)
    {
        b.ToTable("Incidents");
        b.HasKey(x => x.Id);
        b.Property(x => x.Type).HasConversion<string>().HasMaxLength(24);
        b.Property(x => x.Details).HasMaxLength(500);
        b.HasIndex(x => new { x.AttemptId, x.ServerTime });

        b.HasOne(x => x.Attempt)
            .WithMany(x => x.Incidents)
            .HasForeignKey(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AnnouncementConfiguration : IEntityTypeConfiguration<Announcement>
{
    public void Configure(EntityTypeBuilder<Announcement> b)
    {
        b.ToTable("Announcements");
        b.HasKey(x => x.Id);
        b.Property(x => x.Message).IsRequired().HasMaxLength(500);
        b.HasIndex(x => new { x.ExamId, x.CreatedAt });

        b.HasOne(x => x.Exam)
            .WithMany(x => x.Announcements)
            .HasForeignKey(x => x.ExamId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AnnouncementReceiptConfiguration : IEntityTypeConfiguration<AnnouncementReceipt>
{
    public void Configure(EntityTypeBuilder<AnnouncementReceipt> b)
    {
        b.ToTable("AnnouncementReceipts");
        b.HasKey(x => x.Id);
        b.HasIndex(x => new { x.AnnouncementId, x.AttemptId }).IsUnique();

        b.HasOne(x => x.Announcement)
            .WithMany(x => x.Receipts)
            .HasForeignKey(x => x.AnnouncementId)
            .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.Attempt)
            .WithMany(x => x.AnnouncementReceipts)
            .HasForeignKey(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class TimeExtensionConfiguration : IEntityTypeConfiguration<TimeExtension>
{
    public void Configure(EntityTypeBuilder<TimeExtension> b)
    {
        b.ToTable("TimeExtensions", t =>
        {
            t.HasCheckConstraint("CK_TimeExtensions_Minutes", "Minutes > 0");
        });
        b.HasKey(x => x.Id);
        b.Property(x => x.Reason).IsRequired().HasMaxLength(300);
        b.HasIndex(x => x.AttemptId);

        b.HasOne(x => x.Attempt)
            .WithMany(x => x.TimeExtensions)
            .HasForeignKey(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class ScoreHistoryConfiguration : IEntityTypeConfiguration<ScoreHistory>
{
    public void Configure(EntityTypeBuilder<ScoreHistory> b)
    {
        b.ToTable("ScoreHistory");
        b.HasKey(x => x.Id);
        b.Property(x => x.Reason).IsRequired().HasMaxLength(500);
        b.HasIndex(x => new { x.AttemptId, x.ChangedAt });

        b.HasOne(x => x.Attempt)
            .WithMany(x => x.ScoreHistories)
            .HasForeignKey(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class DisputeConfiguration : IEntityTypeConfiguration<Dispute>
{
    public void Configure(EntityTypeBuilder<Dispute> b)
    {
        b.ToTable("Disputes");
        b.HasKey(x => x.Id);
        b.Property(x => x.Category).HasConversion<string>().HasMaxLength(24);
        b.Property(x => x.Status).HasConversion<string>().HasMaxLength(16);
        b.Property(x => x.Reason).IsRequired().HasMaxLength(1000);
        b.Property(x => x.Resolution).HasMaxLength(500);
        b.HasIndex(x => x.AttemptQuestionId)
            .IsUnique()
            .HasFilter("Status = 'Open'");
        b.HasIndex(x => x.AttemptId);

        b.HasOne(x => x.Attempt)
            .WithMany(x => x.Disputes)
            .HasForeignKey(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);

        b.HasOne(x => x.AttemptQuestion)
            .WithMany()
            .HasForeignKey(x => x.AttemptQuestionId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class ResultReportConfiguration : IEntityTypeConfiguration<ResultReport>
{
    public void Configure(EntityTypeBuilder<ResultReport> b)
    {
        b.ToTable("ResultReports");
        b.HasKey(x => x.Id);
        b.Property(x => x.VerificationCode).IsRequired().HasMaxLength(14);
        b.HasIndex(x => x.VerificationCode).IsUnique();
        b.Property(x => x.RevokedReason).HasMaxLength(200);
        b.HasIndex(x => x.AttemptId);

        b.HasOne(x => x.Attempt)
            .WithMany(x => x.ResultReports)
            .HasForeignKey(x => x.AttemptId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public class AdminAuditLogConfiguration : IEntityTypeConfiguration<AdminAuditLog>
{
    public void Configure(EntityTypeBuilder<AdminAuditLog> b)
    {
        b.ToTable("AdminAuditLogs");
        b.HasKey(x => x.Id);
        b.Property(x => x.ActorName).IsRequired().HasMaxLength(100);
        b.Property(x => x.Action).HasConversion<string>().HasMaxLength(32);
        b.Property(x => x.Target).IsRequired().HasMaxLength(200);
        b.Property(x => x.Details).IsRequired().HasMaxLength(500);
        b.HasIndex(x => new { x.At, x.Action });
    }
}

public class ExamAuditLogConfiguration : IEntityTypeConfiguration<ExamAuditLog>
{
    public void Configure(EntityTypeBuilder<ExamAuditLog> b)
    {
        b.ToTable("ExamAuditLogs");
        b.HasKey(x => x.Id);
        b.Property(x => x.Action).HasConversion<string>().HasMaxLength(32);
        b.Property(x => x.Target).IsRequired().HasMaxLength(200);
        b.Property(x => x.Details).IsRequired().HasMaxLength(500);
        b.HasIndex(x => new { x.ExamId, x.At });
    }
}
