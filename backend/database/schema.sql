IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [AdminAuditLogs] (
        [Id] uniqueidentifier NOT NULL,
        [At] datetime2 NOT NULL,
        [ActorId] uniqueidentifier NOT NULL,
        [ActorName] nvarchar(100) NOT NULL,
        [Action] nvarchar(32) NOT NULL,
        [Target] nvarchar(200) NOT NULL,
        [Details] nvarchar(500) NOT NULL,
        CONSTRAINT [PK_AdminAuditLogs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Categories] (
        [Id] uniqueidentifier NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        CONSTRAINT [PK_Categories] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [ExamAuditLogs] (
        [Id] uniqueidentifier NOT NULL,
        [ExamId] uniqueidentifier NOT NULL,
        [At] datetime2 NOT NULL,
        [ActorId] uniqueidentifier NOT NULL,
        [Action] nvarchar(32) NOT NULL,
        [Target] nvarchar(200) NOT NULL,
        [Details] nvarchar(500) NOT NULL,
        CONSTRAINT [PK_ExamAuditLogs] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Users] (
        [Id] uniqueidentifier NOT NULL,
        [FullName] nvarchar(100) NOT NULL,
        [Email] nvarchar(254) NOT NULL,
        [NormalizedEmail] nvarchar(254) NOT NULL,
        [Role] nvarchar(20) NOT NULL,
        [PasswordHash] nvarchar(512) NOT NULL,
        [IsActive] bit NOT NULL,
        [MustChangePassword] bit NOT NULL,
        [SecurityStamp] nvarchar(64) NOT NULL,
        [AccessFailedCount] int NOT NULL,
        [LockoutEndUtc] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        [LastLoginAt] datetime2 NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Users] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Exams] (
        [Id] uniqueidentifier NOT NULL,
        [OwnerId] uniqueidentifier NOT NULL,
        [Title] nvarchar(200) NOT NULL,
        [Instructions] nvarchar(4000) NOT NULL,
        [StartAtUtc] datetime2 NULL,
        [EndAtUtc] datetime2 NULL,
        [DurationMinutes] int NULL,
        [TotalMarks] decimal(7,2) NOT NULL,
        [PassPercentage] int NOT NULL,
        [MultiSelectScoring] nvarchar(32) NOT NULL,
        [DisputeWindowHours] int NOT NULL,
        [ShuffleQuestions] bit NOT NULL,
        [ShuffleOptions] bit NOT NULL,
        [IsPublished] bit NOT NULL,
        [PublishedAt] datetime2 NULL,
        [ResultsPublishedAt] datetime2 NULL,
        [IsDeleted] bit NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Exams] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_Exams_Dates] CHECK (EndAtUtc IS NULL OR StartAtUtc IS NULL OR EndAtUtc > StartAtUtc),
        CONSTRAINT [CK_Exams_PassPct] CHECK (PassPercentage >= 0 AND PassPercentage <= 100),
        CONSTRAINT [FK_Exams_Users_OwnerId] FOREIGN KEY ([OwnerId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Questions] (
        [Id] uniqueidentifier NOT NULL,
        [Type] nvarchar(20) NOT NULL,
        [Text] nvarchar(2000) NOT NULL,
        [CategoryId] uniqueidentifier NOT NULL,
        [Difficulty] nvarchar(16) NOT NULL,
        [DefaultMarks] decimal(7,2) NOT NULL,
        [ModelAnswer] nvarchar(4000) NULL,
        [CreatedById] uniqueidentifier NOT NULL,
        [IsArchived] bit NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Questions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Questions_Categories_CategoryId] FOREIGN KEY ([CategoryId]) REFERENCES [Categories] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Questions_Users_CreatedById] FOREIGN KEY ([CreatedById]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [RefreshTokens] (
        [Id] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [TokenHash] nvarchar(128) NOT NULL,
        [FamilyId] uniqueidentifier NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [AbsoluteExpiresAt] datetime2 NOT NULL,
        [RotatedAt] datetime2 NULL,
        [RevokedAt] datetime2 NULL,
        [ReplacedById] uniqueidentifier NULL,
        CONSTRAINT [PK_RefreshTokens] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_RefreshTokens_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [UserPreferences] (
        [UserId] uniqueidentifier NOT NULL,
        [Theme] nvarchar(16) NOT NULL,
        [FontSize] nvarchar(8) NOT NULL,
        [Layout] nvarchar(24) NOT NULL,
        [HighContrast] bit NOT NULL,
        [GradingLayout] nvarchar(24) NOT NULL,
        [AutoAdvance] bit NOT NULL,
        [BlindGrading] bit NOT NULL,
        CONSTRAINT [PK_UserPreferences] PRIMARY KEY ([UserId]),
        CONSTRAINT [FK_UserPreferences_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Announcements] (
        [Id] uniqueidentifier NOT NULL,
        [ExamId] uniqueidentifier NOT NULL,
        [Message] nvarchar(500) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Announcements] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Announcements_Exams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [Exams] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Attempts] (
        [Id] uniqueidentifier NOT NULL,
        [ExamId] uniqueidentifier NOT NULL,
        [UserId] uniqueidentifier NOT NULL,
        [IsSandbox] bit NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [StartedAt] datetime2 NOT NULL,
        [Deadline] datetime2 NOT NULL,
        [GrantedMinutes] int NOT NULL,
        [SubmittedAt] datetime2 NULL,
        [AutoScore] decimal(7,2) NOT NULL,
        [WrittenScore] decimal(7,2) NOT NULL,
        [TotalScore] decimal(7,2) NOT NULL,
        [IsGraded] bit NOT NULL,
        [LastSeenAt] datetime2 NOT NULL,
        [VerifiedOfflineSeconds] int NOT NULL,
        [LastDeviceId] nvarchar(128) NULL,
        [LastClientSeq] bigint NOT NULL,
        [RowVersion] rowversion NOT NULL,
        CONSTRAINT [PK_Attempts] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Attempts_Exams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [Exams] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Attempts_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Enrollments] (
        [Id] uniqueidentifier NOT NULL,
        [ExamId] uniqueidentifier NOT NULL,
        [CandidateId] uniqueidentifier NOT NULL,
        [EnrolledAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Enrollments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Enrollments_Exams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [Exams] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Enrollments_Users_CandidateId] FOREIGN KEY ([CandidateId]) REFERENCES [Users] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [ExamQuestions] (
        [Id] uniqueidentifier NOT NULL,
        [ExamId] uniqueidentifier NOT NULL,
        [QuestionId] uniqueidentifier NOT NULL,
        [Order] int NOT NULL,
        [Marks] decimal(7,2) NOT NULL,
        CONSTRAINT [PK_ExamQuestions] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_ExamQuestions_Marks] CHECK (Marks > 0),
        CONSTRAINT [FK_ExamQuestions_Exams_ExamId] FOREIGN KEY ([ExamId]) REFERENCES [Exams] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ExamQuestions_Questions_QuestionId] FOREIGN KEY ([QuestionId]) REFERENCES [Questions] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [QuestionOptions] (
        [Id] uniqueidentifier NOT NULL,
        [QuestionId] uniqueidentifier NOT NULL,
        [Text] nvarchar(1000) NOT NULL,
        [IsCorrect] bit NOT NULL,
        [Order] int NOT NULL,
        CONSTRAINT [PK_QuestionOptions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_QuestionOptions_Questions_QuestionId] FOREIGN KEY ([QuestionId]) REFERENCES [Questions] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [AnnouncementReceipts] (
        [Id] uniqueidentifier NOT NULL,
        [AnnouncementId] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [ReceivedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_AnnouncementReceipts] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AnnouncementReceipts_Announcements_AnnouncementId] FOREIGN KEY ([AnnouncementId]) REFERENCES [Announcements] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_AnnouncementReceipts_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [AttemptQuestions] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [SourceQuestionId] uniqueidentifier NOT NULL,
        [Order] int NOT NULL,
        [Type] nvarchar(20) NOT NULL,
        [Text] nvarchar(2000) NOT NULL,
        [Marks] decimal(7,2) NOT NULL,
        [ScoringRule] nvarchar(32) NOT NULL,
        [ModelAnswer] nvarchar(4000) NULL,
        [AwardedMarks] decimal(7,2) NULL,
        [Feedback] nvarchar(1000) NULL,
        [GradedById] uniqueidentifier NULL,
        [GradedAt] datetime2 NULL,
        [IsVoided] bit NOT NULL,
        CONSTRAINT [PK_AttemptQuestions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AttemptQuestions_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Incidents] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [Type] nvarchar(24) NOT NULL,
        [Details] nvarchar(500) NOT NULL,
        [ClientTime] datetime2 NULL,
        [ServerTime] datetime2 NOT NULL,
        CONSTRAINT [PK_Incidents] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Incidents_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [ResultReports] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [VerificationCode] nvarchar(14) NOT NULL,
        [Percentage] decimal(7,2) NOT NULL,
        [IssuedAt] datetime2 NOT NULL,
        [RevokedAt] datetime2 NULL,
        [RevokedReason] nvarchar(200) NULL,
        CONSTRAINT [PK_ResultReports] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ResultReports_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [ScoreHistory] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [AttemptQuestionId] uniqueidentifier NOT NULL,
        [OldMarks] decimal(7,2) NOT NULL,
        [NewMarks] decimal(7,2) NOT NULL,
        [Reason] nvarchar(500) NOT NULL,
        [ChangedById] uniqueidentifier NOT NULL,
        [ChangedAt] datetime2 NOT NULL,
        [AfterPublication] bit NOT NULL,
        CONSTRAINT [PK_ScoreHistory] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_ScoreHistory_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Scratchpads] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [Content] nvarchar(max) NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Scratchpads] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Scratchpads_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [TimeExtensions] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [Minutes] int NOT NULL,
        [Reason] nvarchar(300) NOT NULL,
        [GrantedById] uniqueidentifier NOT NULL,
        [GrantedAt] datetime2 NOT NULL,
        [PreviousDeadline] datetime2 NOT NULL,
        [NewDeadline] datetime2 NOT NULL,
        CONSTRAINT [PK_TimeExtensions] PRIMARY KEY ([Id]),
        CONSTRAINT [CK_TimeExtensions_Minutes] CHECK (Minutes > 0),
        CONSTRAINT [FK_TimeExtensions_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Answers] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptQuestionId] uniqueidentifier NOT NULL,
        [WrittenText] nvarchar(max) NULL,
        [IsMarkedForReview] bit NOT NULL,
        [ClientSeq] bigint NOT NULL,
        [SavedAt] datetime2 NULL,
        CONSTRAINT [PK_Answers] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Answers_AttemptQuestions_AttemptQuestionId] FOREIGN KEY ([AttemptQuestionId]) REFERENCES [AttemptQuestions] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [AttemptOptions] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptQuestionId] uniqueidentifier NOT NULL,
        [Text] nvarchar(1000) NOT NULL,
        [IsCorrect] bit NOT NULL,
        [Order] int NOT NULL,
        CONSTRAINT [PK_AttemptOptions] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AttemptOptions_AttemptQuestions_AttemptQuestionId] FOREIGN KEY ([AttemptQuestionId]) REFERENCES [AttemptQuestions] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [Disputes] (
        [Id] uniqueidentifier NOT NULL,
        [AttemptId] uniqueidentifier NOT NULL,
        [AttemptQuestionId] uniqueidentifier NOT NULL,
        [Category] nvarchar(24) NOT NULL,
        [Reason] nvarchar(1000) NOT NULL,
        [Status] nvarchar(16) NOT NULL,
        [Resolution] nvarchar(500) NULL,
        [CreatedAt] datetime2 NOT NULL,
        [ResolvedAt] datetime2 NULL,
        [ResolvedById] uniqueidentifier NULL,
        CONSTRAINT [PK_Disputes] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Disputes_AttemptQuestions_AttemptQuestionId] FOREIGN KEY ([AttemptQuestionId]) REFERENCES [AttemptQuestions] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_Disputes_Attempts_AttemptId] FOREIGN KEY ([AttemptId]) REFERENCES [Attempts] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE TABLE [AnswerSelections] (
        [Id] uniqueidentifier NOT NULL,
        [AnswerId] uniqueidentifier NOT NULL,
        [AttemptOptionId] uniqueidentifier NOT NULL,
        CONSTRAINT [PK_AnswerSelections] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_AnswerSelections_Answers_AnswerId] FOREIGN KEY ([AnswerId]) REFERENCES [Answers] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_AnswerSelections_AttemptOptions_AttemptOptionId] FOREIGN KEY ([AttemptOptionId]) REFERENCES [AttemptOptions] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AdminAuditLogs_At_Action] ON [AdminAuditLogs] ([At], [Action]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_AnnouncementReceipts_AnnouncementId_AttemptId] ON [AnnouncementReceipts] ([AnnouncementId], [AttemptId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AnnouncementReceipts_AttemptId] ON [AnnouncementReceipts] ([AttemptId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Announcements_ExamId_CreatedAt] ON [Announcements] ([ExamId], [CreatedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Answers_AttemptQuestionId] ON [Answers] ([AttemptQuestionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_AnswerSelections_AnswerId_AttemptOptionId] ON [AnswerSelections] ([AnswerId], [AttemptOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AnswerSelections_AttemptOptionId] ON [AnswerSelections] ([AttemptOptionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AttemptOptions_AttemptQuestionId_Order] ON [AttemptOptions] ([AttemptQuestionId], [Order]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_AttemptQuestions_AttemptId_Order] ON [AttemptQuestions] ([AttemptId], [Order]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Attempts_ExamId_UserId] ON [Attempts] ([ExamId], [UserId]) WHERE IsSandbox = 0');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Attempts_Status_Deadline] ON [Attempts] ([Status], [Deadline]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Attempts_UserId] ON [Attempts] ([UserId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Categories_Name] ON [Categories] ([Name]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Disputes_AttemptId] ON [Disputes] ([AttemptId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Disputes_AttemptQuestionId] ON [Disputes] ([AttemptQuestionId]) WHERE Status = ''Open''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Enrollments_CandidateId] ON [Enrollments] ([CandidateId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Enrollments_ExamId_CandidateId] ON [Enrollments] ([ExamId], [CandidateId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ExamAuditLogs_ExamId_At] ON [ExamAuditLogs] ([ExamId], [At]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ExamQuestions_ExamId_Order] ON [ExamQuestions] ([ExamId], [Order]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_ExamQuestions_ExamId_QuestionId] ON [ExamQuestions] ([ExamId], [QuestionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ExamQuestions_QuestionId] ON [ExamQuestions] ([QuestionId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Exams_OwnerId_IsDeleted_IsPublished] ON [Exams] ([OwnerId], [IsDeleted], [IsPublished]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Incidents_AttemptId_ServerTime] ON [Incidents] ([AttemptId], [ServerTime]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_QuestionOptions_QuestionId_Order] ON [QuestionOptions] ([QuestionId], [Order]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Questions_CategoryId_Difficulty_Type_IsArchived] ON [Questions] ([CategoryId], [Difficulty], [Type], [IsArchived]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Questions_CreatedById] ON [Questions] ([CreatedById]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_RefreshTokens_TokenHash] ON [RefreshTokens] ([TokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_RefreshTokens_UserId_FamilyId] ON [RefreshTokens] ([UserId], [FamilyId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ResultReports_AttemptId] ON [ResultReports] ([AttemptId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_ResultReports_VerificationCode] ON [ResultReports] ([VerificationCode]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_ScoreHistory_AttemptId_ChangedAt] ON [ScoreHistory] ([AttemptId], [ChangedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Scratchpads_AttemptId] ON [Scratchpads] ([AttemptId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_TimeExtensions_AttemptId] ON [TimeExtensions] ([AttemptId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Users_NormalizedEmail] ON [Users] ([NormalizedEmail]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    CREATE INDEX [IX_Users_Role_IsActive] ON [Users] ([Role], [IsActive]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261127092358_InitialCreate'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261127092358_InitialCreate', N'10.0.0');
END;

COMMIT;
GO

