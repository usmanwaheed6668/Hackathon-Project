using ExamShield.Core.Entities;
using ExamShield.Core.Enums;
using ExamShield.Core.Interfaces;
using ExamShield.Core.Services;
using ExamShield.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace ExamShield.Infrastructure.Seeding;

public static class DatabaseSeeder
{
    public static async Task SeedAsync(
        ExamDbContext db,
        IPasswordHashingService hasher,
        IVerificationCodeGenerator codeGen,
        TimeProvider timeProvider,
        string demoPassword,
        bool reset = false,
        CancellationToken ct = default)
    {
        if (reset)
        {
            await ClearAllAsync(db, ct);
        }

        if (await db.Users.AnyAsync(ct))
        {
            return; // Idempotent: already seeded
        }

        var now = timeProvider.GetUtcNow().UtcDateTime;

        // 1. Users (40 total: 1 Admin, 2 Examiners, 37 Candidates)
        var users = new List<User>();
        User MakeUser(string name, string email, Role role, int daysAgo, bool active = true)
        {
            var u = new User
            {
                Id = Guid.NewGuid(),
                FullName = name,
                Email = email,
                NormalizedEmail = email.ToUpperInvariant(),
                Role = role,
                IsActive = active,
                MustChangePassword = false,
                SecurityStamp = Guid.NewGuid().ToString("N"),
                CreatedAt = now.AddDays(-daysAgo),
            };
            u.PasswordHash = hasher.HashPassword(u, demoPassword);
            users.Add(u);
            return u;
        }

        var admin = MakeUser("Dr. Tariq Mahmood", "admin@examshield.test", Role.Admin, 60);
        var imran = MakeUser("Dr. Imran Qureshi", "examiner@examshield.test", Role.Examiner, 55);
        var noor = MakeUser("Dr. Noor Fatima", "noor.examiner@examshield.test", Role.Examiner, 45);

        var ali = MakeUser("Ali Raza", "ali.candidate@examshield.test", Role.Candidate, 30);
        var hamza = MakeUser("Hamza Khan", "hamza.candidate@examshield.test", Role.Candidate, 29);
        var fatima = MakeUser("Fatima Noor", "fatima.candidate@examshield.test", Role.Candidate, 28);
        var ayesha = MakeUser("Ayesha Siddiqui", "ayesha.candidate@examshield.test", Role.Candidate, 27);
        var bilal = MakeUser("Bilal Ahmed", "bilal.candidate@examshield.test", Role.Candidate, 25); // 0 enrollments!
        var daniyal = MakeUser("Daniyal Tariq", "daniyal.candidate@examshield.test", Role.Candidate, 24);
        var sara = MakeUser("Sara Khalid", "sara.candidate@examshield.test", Role.Candidate, 23);

        var extraCandidates = new List<User>();
        for (int i = 11; i <= 40; i++)
        {
            extraCandidates.Add(MakeUser($"Candidate {i}", $"candidate{i}@examshield.test", Role.Candidate, 20 - (i % 15), active: i != 39));
        }

        await db.Users.AddRangeAsync(users, ct);

        // 2. Categories (6)
        var catNames = new[]
        {
            "Relational Databases",
            "OOP and Design Patterns",
            "Operating Systems",
            "Data Structures",
            "Networks",
            "Algorithms"
        };
        var categories = catNames.Select(n => new Category { Id = Guid.NewGuid(), Name = n }).ToList();
        await db.Categories.AddRangeAsync(categories, ct);

        // 3. Questions (42 total, 8 unused)
        var questions = new List<Question>();
        var qOptions = new List<QuestionOption>();

        Question AddQ(
            Category cat,
            QuestionType type,
            Difficulty diff,
            decimal marks,
            string text,
            User creator,
            (string Text, bool Correct)[]? opts = null,
            string? modelAnswer = null)
        {
            var q = new Question
            {
                Id = Guid.NewGuid(),
                CategoryId = cat.Id,
                Type = type,
                Difficulty = diff,
                DefaultMarks = marks,
                Text = text,
                ModelAnswer = modelAnswer,
                CreatedById = creator.Id,
            };
            questions.Add(q);
            if (opts != null)
            {
                for (int i = 0; i < opts.Length; i++)
                {
                    qOptions.Add(new QuestionOption
                    {
                        Id = Guid.NewGuid(),
                        QuestionId = q.Id,
                        Text = opts[i].Text,
                        IsCorrect = opts[i].Correct,
                        Order = i + 1,
                    });
                }
            }
            return q;
        }

        // DB Questions (5 used in Database Systems Midterm)
        var dbQ1 = AddQ(categories[0], QuestionType.SingleChoice, Difficulty.Easy, 2m,
            "Which normal form eliminates transitive dependencies of non-key attributes on the primary key?", imran,
            [("1NF", false), ("2NF", false), ("3NF", true), ("4NF", false)]);
        var dbQ2 = AddQ(categories[0], QuestionType.MultiSelect, Difficulty.Medium, 4m,
            "Which statements about `B+ Tree` indexes are true in relational database engines?", imran,
            [("Data pointers stored at leaf level", true), ("Leaf nodes linked sequentially", true), ("Lookup is strictly O(1)", false), ("Internal nodes store routing keys", true)]);
        var dbQ3 = AddQ(categories[0], QuestionType.SingleChoice, Difficulty.Easy, 4m,
            "What does `LEFT OUTER JOIN` guarantee between tables `A` and `B`?", imran,
            [("Only matching rows", false), ("All rows from A with NULL for unmatched B", true), ("All rows from B only", false)]);
        var dbQ4 = AddQ(categories[0], QuestionType.SingleChoice, Difficulty.Medium, 4m,
            "Which ACID property guarantees that committed changes survive power loss?", imran,
            [("Atomicity", false), ("Consistency", false), ("Isolation", false), ("Durability", true)]);
        var dbQ5 = AddQ(categories[0], QuestionType.Written, Difficulty.Hard, 6m,
            "Explain the difference between `READ COMMITTED` and `SERIALIZABLE` isolation levels and name one anomaly prevented by `SERIALIZABLE`.",
            imran, null, "Contrast snapshot/statement locks vs serializability; phantom read or non-repeatable read prevented.");

        // OS Questions
        var osQ1 = AddQ(categories[2], QuestionType.SingleChoice, Difficulty.Easy, 3m,
            "Which scheduling algorithm can cause starvation for long CPU-bound processes?", imran,
            [("Round Robin", false), ("FCFS", false), ("Shortest Job First", true)]);
        var osQ2 = AddQ(categories[2], QuestionType.MultiSelect, Difficulty.Medium, 4m,
            "Which conditions are part of Coffman deadlock conditions?", imran,
            [("Mutual exclusion", true), ("Hold and wait", true), ("Preemption allowed", false), ("Circular wait", true)]);
        var osQ3 = AddQ(categories[2], QuestionType.Written, Difficulty.Hard, 8m,
            "Describe how `Belady's anomaly` occurs in FIFO page replacement and why LRU does not suffer from it.",
            imran, null, "FIFO violates the stack inclusion property; LRU satisfies it so adding frames never increases faults.");

        // DS Questions
        var dsQ1 = AddQ(categories[3], QuestionType.SingleChoice, Difficulty.Easy, 5m,
            "What is the worst-case search complexity in a balanced AVL Tree with `n` nodes?", imran,
            [("O(1)", false), ("O(log n)", true), ("O(n)", false)]);
        var dsQ2 = AddQ(categories[3], QuestionType.Written, Difficulty.Medium, 5m,
            "Briefly explain how hash collisions are resolved using separate chaining versus open addressing.",
            imran, null, "Separate chaining uses linked buckets; open addressing probes alternative slots in the array.");

        // Web/Net & Algo Questions
        var netQ1 = AddQ(categories[4], QuestionType.SingleChoice, Difficulty.Easy, 5m,
            "Which transport-layer protocol provides connection-oriented, reliable byte-stream delivery?", imran,
            [("UDP", false), ("TCP", true), ("ICMP", false)]);
        var netQ2 = AddQ(categories[4], QuestionType.MultiSelect, Difficulty.Medium, 5m,
            "Which HTTP status codes indicate a client-side error (`4xx`)?", imran,
            [("401 Unauthorized", true), ("404 Not Found", true), ("502 Bad Gateway", false), ("429 Too Many Requests", true)]);

        var algQ1 = AddQ(categories[5], QuestionType.SingleChoice, Difficulty.Medium, 5m,
            "Which algorithm finds shortest paths in a graph with negative edge weights?", imran,
            [("Dijkstra", false), ("Bellman-Ford", true), ("Prim", false)]);
        var algQ2 = AddQ(categories[5], QuestionType.Written, Difficulty.Hard, 5m,
            "State the two key properties required for Dynamic Programming to apply.",
            imran, null, "Optimal substructure and overlapping subproblems.");

        var oopQ1 = AddQ(categories[1], QuestionType.SingleChoice, Difficulty.Easy, 5m,
            "Which SOLID principle states that subtypes must be substitutable for their base types?", noor,
            [("SRP", false), ("OCP", false), ("LSP", true), ("DIP", false)]);

        // Fill remaining up to 42 total (34 used/bank + 8 explicitly unused)
        for (int i = questions.Count + 1; i <= 42; i++)
        {
            var cat = categories[i % categories.Count];
            var creator = i % 3 == 0 ? noor : imran;
            var type = i % 3 == 0 ? QuestionType.Written : i % 2 == 0 ? QuestionType.MultiSelect : QuestionType.SingleChoice;
            AddQ(
                cat,
                type,
                (Difficulty)(i % 3),
                type == QuestionType.Written ? 5m : 3m,
                $"Question #{i}: Evaluate the core concept in `{cat.Name}` for case {i}.",
                creator,
                type == QuestionType.Written ? null : [("Primary valid option", true), ("Secondary option", type == QuestionType.MultiSelect), ("Distractor", false)],
                type == QuestionType.Written ? "Award marks for accurate technical explanation." : null);
        }

        await db.Questions.AddRangeAsync(questions, ct);
        await db.QuestionOptions.AddRangeAsync(qOptions, ct);

        // 4. Exams (6 for Imran + 2 for Noor)
        var examDb = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = imran.Id,
            Title = "Database Systems Midterm",
            Instructions = "1. Read each question carefully.\n2. Your timer runs on the server.\n3. Pasting is disabled in written fields.",
            StartAtUtc = now.AddHours(-1),
            EndAtUtc = now.AddHours(5),
            DurationMinutes = 60,
            TotalMarks = 20m,
            PassPercentage = 50,
            MultiSelectScoring = MultiSelectScoring.PartialWithPenalty,
            DisputeWindowHours = 48,
            ShuffleQuestions = true,
            ShuffleOptions = true,
            IsPublished = true,
            PublishedAt = now.AddHours(-2),
        };

        var pktTomorrow9 = TimeHelper.GetKarachiDayBoundsUtc(now).EndUtc.AddHours(4); // tomorrow 09:00 PKT (04:00 UTC)
        var examWeb = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = imran.Id,
            Title = "Web Engineering Quiz 2",
            Instructions = "1. Covers HTTP semantics and status codes.\n2. Complete within 20 minutes.",
            StartAtUtc = pktTomorrow9,
            EndAtUtc = pktTomorrow9.AddHours(3),
            DurationMinutes = 20,
            TotalMarks = 10m,
            PassPercentage = 50,
            MultiSelectScoring = MultiSelectScoring.AllOrNothing,
            DisputeWindowHours = 24,
            IsPublished = true,
            PublishedAt = now.AddDays(-1),
        };

        var examOs = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = imran.Id,
            Title = "Operating Systems Midterm",
            Instructions = "1. Covers CPU scheduling and virtual memory.",
            StartAtUtc = now.AddDays(-3),
            EndAtUtc = now.AddDays(-3).AddHours(2),
            DurationMinutes = 60,
            TotalMarks = 15m,
            PassPercentage = 50,
            MultiSelectScoring = MultiSelectScoring.PartialWithPenalty,
            DisputeWindowHours = 48,
            IsPublished = true,
            PublishedAt = now.AddDays(-4),
            ResultsPublishedAt = null, // Ready to publish!
        };

        var examNetDraft = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = imran.Id,
            Title = "Computer Networks Lab Test",
            Instructions = "Draft instructions for Networks Lab.",
            StartAtUtc = now.AddDays(4),
            EndAtUtc = now.AddDays(4).AddHours(2),
            DurationMinutes = 45,
            TotalMarks = 10m,
            PassPercentage = 50,
            IsPublished = false,
        };

        var examDsPublished = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = imran.Id,
            Title = "Data Structures Quiz",
            Instructions = "1. Covers AVL trees and hashing.",
            StartAtUtc = now.AddDays(-2),
            EndAtUtc = now.AddDays(-2).AddHours(2),
            DurationMinutes = 30,
            TotalMarks = 10m,
            PassPercentage = 50,
            DisputeWindowHours = 72,
            IsPublished = true,
            PublishedAt = now.AddDays(-3),
            ResultsPublishedAt = now.AddHours(-24), // Dispute window open (~48h left)
        };

        var examAlgoPending = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = imran.Id,
            Title = "Algorithms Quiz",
            Instructions = "1. Covers shortest paths and DP.",
            StartAtUtc = now.AddDays(-1),
            EndAtUtc = now.AddDays(-1).AddHours(2),
            DurationMinutes = 30,
            TotalMarks = 10m,
            PassPercentage = 50,
            IsPublished = true,
            PublishedAt = now.AddDays(-2),
        };

        var examNoor1 = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = noor.Id,
            Title = "Compiler Construction Quiz",
            Instructions = "Lexical analysis.",
            StartAtUtc = now.AddDays(2),
            EndAtUtc = now.AddDays(2).AddHours(2),
            DurationMinutes = 30,
            TotalMarks = 5m,
            PassPercentage = 50,
            IsPublished = true,
            PublishedAt = now.AddDays(-1),
        };

        var examNoor2 = new Exam
        {
            Id = Guid.NewGuid(),
            OwnerId = noor.Id,
            Title = "Automata Theory Midterm",
            Instructions = "Draft automata exam.",
            IsPublished = false,
            TotalMarks = 5m,
        };

        var allExams = new[] { examDb, examWeb, examOs, examNetDraft, examDsPublished, examAlgoPending, examNoor1, examNoor2 };
        await db.Exams.AddRangeAsync(allExams, ct);

        // ExamQuestions
        void AssignQs(Exam ex, params (Question Q, decimal Marks)[] list)
        {
            for (int i = 0; i < list.Length; i++)
            {
                db.ExamQuestions.Add(new ExamQuestion
                {
                    Id = Guid.NewGuid(),
                    ExamId = ex.Id,
                    QuestionId = list[i].Q.Id,
                    Order = i + 1,
                    Marks = list[i].Marks,
                });
            }
        }

        AssignQs(examDb, (dbQ1, 2m), (dbQ2, 4m), (dbQ3, 4m), (dbQ4, 4m), (dbQ5, 6m));
        AssignQs(examWeb, (netQ1, 5m), (netQ2, 5m));
        AssignQs(examOs, (osQ1, 3m), (osQ2, 4m), (osQ3, 8m));
        AssignQs(examNetDraft, (netQ1, 5m), (netQ2, 5m));
        AssignQs(examDsPublished, (dsQ1, 5m), (dsQ2, 5m));
        AssignQs(examAlgoPending, (algQ1, 5m), (algQ2, 5m));
        AssignQs(examNoor1, (oopQ1, 5m));
        AssignQs(examNoor2, (oopQ1, 5m));

        // Enrollments (Bilal gets ZERO!)
        void Enroll(Exam ex, params User[] cands)
        {
            foreach (var c in cands)
            {
                db.Enrollments.Add(new Enrollment
                {
                    Id = Guid.NewGuid(),
                    ExamId = ex.Id,
                    CandidateId = c.Id,
                    EnrolledAt = now.AddDays(-5),
                });
            }
        }

        Enroll(examDb, ali, hamza, ayesha, sara, fatima, daniyal);
        Enroll(examWeb, new[] { ali, hamza, fatima, ayesha, daniyal, sara }.Concat(extraCandidates.Take(32)).ToArray()); // 38 enrolled
        Enroll(examOs, ali, hamza, fatima, ayesha);
        Enroll(examDsPublished, ali, hamza, fatima);
        Enroll(examAlgoPending, ali);
        Enroll(examNoor1, ali);

        // Helper to snapshot attempt
        Attempt CreateAttemptSnapshot(
            Exam ex,
            User cand,
            (Question Q, decimal Marks)[] qDefs,
            AttemptStatus status,
            DateTime startedAt,
            DateTime deadline,
            DateTime? submittedAt,
            DateTime lastSeenAt,
            int offlineSec = 0)
        {
            var att = new Attempt
            {
                Id = Guid.NewGuid(),
                ExamId = ex.Id,
                UserId = cand.Id,
                Status = status,
                StartedAt = startedAt,
                Deadline = deadline,
                SubmittedAt = submittedAt,
                LastSeenAt = lastSeenAt,
                VerifiedOfflineSeconds = offlineSec,
                Scratchpad = new Scratchpad { Id = Guid.NewGuid(), Content = string.Empty, UpdatedAt = lastSeenAt },
            };

            for (int i = 0; i < qDefs.Length; i++)
            {
                var (srcQ, marks) = qDefs[i];
                var aq = new AttemptQuestion
                {
                    Id = Guid.NewGuid(),
                    AttemptId = att.Id,
                    SourceQuestionId = srcQ.Id,
                    Order = i + 1,
                    Type = srcQ.Type,
                    Text = srcQ.Text,
                    Marks = marks,
                    ScoringRule = ex.MultiSelectScoring,
                    ModelAnswer = srcQ.ModelAnswer,
                };
                var srcOpts = qOptions.Where(o => o.QuestionId == srcQ.Id).OrderBy(o => o.Order).ToList();
                foreach (var so in srcOpts)
                {
                    aq.Options.Add(new AttemptOption
                    {
                        Id = Guid.NewGuid(),
                        AttemptQuestionId = aq.Id,
                        Text = so.Text,
                        IsCorrect = so.IsCorrect,
                        Order = so.Order,
                    });
                }
                aq.Answer = new Answer
                {
                    Id = Guid.NewGuid(),
                    AttemptQuestionId = aq.Id,
                };
                att.AttemptQuestions.Add(aq);
            }
            return att;
        }

        // Database Systems Midterm Attempts:
        // Hamza InProgress (2 of 5 answered, 12:00 left, 192s offline)
        var hamzaDb = CreateAttemptSnapshot(
            examDb, hamza,
            [(dbQ1, 2m), (dbQ2, 4m), (dbQ3, 4m), (dbQ4, 4m), (dbQ5, 6m)],
            AttemptStatus.InProgress, now.AddMinutes(-48), now.AddMinutes(12), null, now.AddSeconds(-70), 192);
        var hq1 = hamzaDb.AttemptQuestions.First(q => q.Order == 1);
        hq1.Answer!.Selections.Add(new AnswerSelection { Id = Guid.NewGuid(), AnswerId = hq1.Answer.Id, AttemptOptionId = hq1.Options.First(o => o.IsCorrect).Id });
        hq1.Answer.ClientSeq = 1;
        hq1.Answer.SavedAt = now.AddMinutes(-10);

        var hq2 = hamzaDb.AttemptQuestions.First(q => q.Order == 2);
        hq2.Answer!.IsMarkedForReview = true;
        hq2.Answer.Selections.Add(new AnswerSelection { Id = Guid.NewGuid(), AnswerId = hq2.Answer.Id, AttemptOptionId = hq2.Options.First(o => o.IsCorrect).Id });
        hq2.Answer.ClientSeq = 2;
        hq2.Answer.SavedAt = now.AddMinutes(-8);
        hamzaDb.LastClientSeq = 2;
        hamzaDb.Incidents.Add(new Incident { Id = Guid.NewGuid(), AttemptId = hamzaDb.Id, Type = IncidentType.Offline, Details = "Offline ~192 s", ServerTime = now.AddMinutes(-6) });

        // Sara InProgress (focus-lost incident)
        var saraDb = CreateAttemptSnapshot(
            examDb, sara,
            [(dbQ1, 2m), (dbQ2, 4m), (dbQ3, 4m), (dbQ4, 4m), (dbQ5, 6m)],
            AttemptStatus.InProgress, now.AddMinutes(-20), now.AddMinutes(40), null, now.AddSeconds(-10));
        saraDb.Incidents.Add(new Incident { Id = Guid.NewGuid(), AttemptId = saraDb.Id, Type = IncidentType.TabHidden, Details = "Visibility lost", ServerTime = now.AddMinutes(-4) });

        // Daniyal Submitted
        var daniyalDb = CreateAttemptSnapshot(
            examDb, daniyal,
            [(dbQ1, 2m), (dbQ2, 4m), (dbQ3, 4m), (dbQ4, 4m), (dbQ5, 6m)],
            AttemptStatus.Submitted, now.AddMinutes(-50), now.AddMinutes(10), now.AddMinutes(-5), now.AddMinutes(-5));

        // Operating Systems Midterm (Completed, fully graded, unpublished) -> includes Ayesha ("Result pending")
        var ayeshaOs = CreateAttemptSnapshot(
            examOs, ayesha, [(osQ1, 3m), (osQ2, 4m), (osQ3, 8m)],
            AttemptStatus.Submitted, now.AddDays(-3), now.AddDays(-3).AddHours(1), now.AddDays(-3).AddMinutes(45), now.AddDays(-3).AddMinutes(45));
        foreach (var q in ayeshaOs.AttemptQuestions)
        {
            if (q.Type == QuestionType.Written)
            {
                q.Answer!.WrittenText = "FIFO violates inclusion property while LRU preserves it.";
                q.AwardedMarks = 6m;
                q.GradedById = imran.Id;
                q.GradedAt = now.AddDays(-2);
            }
            else
            {
                q.AwardedMarks = q.Marks;
            }
        }
        GradingCalculator.RecalculateAttemptTotals(ayeshaOs);

        // Data Structures Quiz (Published, dispute window open)
        Attempt BuildDsAttempt(User u, decimal writtenMarks, string? writtenFeedback = null)
        {
            var att = CreateAttemptSnapshot(
                examDsPublished, u, [(dsQ1, 5m), (dsQ2, 5m)],
                AttemptStatus.Submitted, now.AddDays(-2), now.AddDays(-2).AddMinutes(30), now.AddDays(-2).AddMinutes(22), now.AddDays(-2).AddMinutes(22));
            var q1 = att.AttemptQuestions.First(q => q.Order == 1);
            var q1Opt = u == hamza ? q1.Options.First(o => !o.IsCorrect) : q1.Options.First(o => o.IsCorrect);
            q1.Answer!.Selections.Add(new AnswerSelection { Id = Guid.NewGuid(), AnswerId = q1.Answer.Id, AttemptOptionId = q1Opt.Id });
            q1.AwardedMarks = q1Opt.IsCorrect ? 5m : 0m;

            var q2 = att.AttemptQuestions.First(q => q.Order == 2);
            q2.Answer!.WrittenText = "Separate chaining uses linked lists per bucket; open addressing probes next slots.";
            q2.AwardedMarks = writtenMarks;
            q2.Feedback = writtenFeedback;
            q2.GradedById = imran.Id;
            q2.GradedAt = now.AddDays(-1);
            GradingCalculator.RecalculateAttemptTotals(att);
            return att;
        }

        var aliDs = BuildDsAttempt(ali, 4m, "Good explanation.");
        var hamzaDs = BuildDsAttempt(hamza, 2m, "Too brief on open addressing.");
        var fatimaDs = BuildDsAttempt(fatima, 5m, "Updated after dispute review.");

        // Report for Ali
        db.ResultReports.Add(new ResultReport
        {
            Id = Guid.NewGuid(),
            AttemptId = aliDs.Id,
            VerificationCode = "K7M9-P4Q2-R8V3",
            Percentage = ExamLifecycleService.ComputeRoundedPercentage(aliDs.TotalScore, 10m),
            IssuedAt = now.AddHours(-20),
        });

        // Disputes: Hamza Open, Fatima Accepted + ScoreHistory
        var hamzaQ2 = hamzaDs.AttemptQuestions.First(q => q.Order == 2);
        db.Disputes.Add(new Dispute
        {
            Id = Guid.NewGuid(),
            AttemptId = hamzaDs.Id,
            AttemptQuestionId = hamzaQ2.Id,
            Category = DisputeCategory.GradingError,
            Reason = "I explained both separate chaining and open addressing clearly. Requesting review.",
            Status = DisputeStatus.Open,
            CreatedAt = now.AddHours(-8),
        });

        var fatimaQ2 = fatimaDs.AttemptQuestions.First(q => q.Order == 2);
        db.Disputes.Add(new Dispute
        {
            Id = Guid.NewGuid(),
            AttemptId = fatimaDs.Id,
            AttemptQuestionId = fatimaQ2.Id,
            Category = DisputeCategory.GradingError,
            Reason = "My explanation covered probing sequence and load factor impact.",
            Status = DisputeStatus.Accepted,
            Resolution = "Accepted after review; marks updated from 3.5 to 5.0.",
            CreatedAt = now.AddHours(-16),
            ResolvedAt = now.AddHours(-10),
            ResolvedById = imran.Id,
        });
        db.ScoreHistories.Add(new ScoreHistory
        {
            Id = Guid.NewGuid(),
            AttemptId = fatimaDs.Id,
            AttemptQuestionId = fatimaQ2.Id,
            OldMarks = 3.5m,
            NewMarks = 5.0m,
            Reason = "Accepted after review; marks updated from 3.5 to 5.0.",
            ChangedById = imran.Id,
            ChangedAt = now.AddHours(-10),
            AfterPublication = true,
        });

        // Algorithms Quiz (Completed with 1 written answer awaiting grading)
        var aliAlgo = CreateAttemptSnapshot(
            examAlgoPending, ali, [(algQ1, 5m), (algQ2, 5m)],
            AttemptStatus.Submitted, now.AddDays(-1), now.AddDays(-1).AddMinutes(30), now.AddDays(-1).AddMinutes(20), now.AddDays(-1).AddMinutes(20));
        var aq1 = aliAlgo.AttemptQuestions.First(q => q.Order == 1);
        aq1.Answer!.Selections.Add(new AnswerSelection { Id = Guid.NewGuid(), AnswerId = aq1.Answer.Id, AttemptOptionId = aq1.Options.First(o => o.IsCorrect).Id });
        aq1.AwardedMarks = 5m;
        var aq2 = aliAlgo.AttemptQuestions.First(q => q.Order == 2);
        aq2.Answer!.WrittenText = "Optimal substructure and overlapping subproblems.";
        aq2.AwardedMarks = null; // Pending written grading!
        GradingCalculator.RecalculateAttemptTotals(aliAlgo);

        await db.Attempts.AddRangeAsync([hamzaDb, saraDb, daniyalDb, ayeshaOs, aliDs, hamzaDs, fatimaDs, aliAlgo], ct);

        // Announcements
        db.Announcements.Add(new Announcement
        {
            Id = Guid.NewGuid(),
            ExamId = examDb.Id,
            Message = "Ensure you explain both isolation anomalies in Question 5.",
            CreatedAt = now.AddMinutes(-15),
        });

        // Admin & Exam Audit Logs (~10 entries)
        for (int i = 1; i <= 10; i++)
        {
            db.AdminAuditLogs.Add(new AdminAuditLog
            {
                Id = Guid.NewGuid(),
                At = now.AddDays(-i),
                ActorId = admin.Id,
                ActorName = admin.FullName,
                Action = i % 2 == 0 ? AdminAuditAction.UserCreated : AdminAuditAction.UserUpdated,
                Target = $"Candidate {i}",
                Details = $"Seeded admin audit entry #{i}",
            });
        }

        db.ExamAuditLogs.AddRange(
            new ExamAuditLog { Id = Guid.NewGuid(), ExamId = examDb.Id, At = now.AddHours(-2), ActorId = imran.Id, Action = ExamAuditAction.ExamPublished, Target = examDb.Title, Details = "Published Database Systems Midterm" },
            new ExamAuditLog { Id = Guid.NewGuid(), ExamId = examDsPublished.Id, At = now.AddHours(-24), ActorId = imran.Id, Action = ExamAuditAction.ResultsPublished, Target = examDsPublished.Title, Details = "Published Data Structures Quiz results" },
            new ExamAuditLog { Id = Guid.NewGuid(), ExamId = examDsPublished.Id, At = now.AddHours(-10), ActorId = imran.Id, Action = ExamAuditAction.DisputeAccepted, Target = "Fatima Noor", Details = "Accepted dispute on Q2" }
        );

        await db.SaveChangesAsync(ct);
    }

    private static async Task ClearAllAsync(ExamDbContext db, CancellationToken ct)
    {
        db.AnnouncementReceipts.RemoveRange(db.AnnouncementReceipts);
        db.Announcements.RemoveRange(db.Announcements);
        db.AnswerSelections.RemoveRange(db.AnswerSelections);
        db.Answers.RemoveRange(db.Answers);
        db.AttemptOptions.RemoveRange(db.AttemptOptions);
        db.Disputes.RemoveRange(db.Disputes);
        db.ScoreHistories.RemoveRange(db.ScoreHistories);
        db.ResultReports.RemoveRange(db.ResultReports);
        db.TimeExtensions.RemoveRange(db.TimeExtensions);
        db.Incidents.RemoveRange(db.Incidents);
        db.Scratchpads.RemoveRange(db.Scratchpads);
        db.AttemptQuestions.RemoveRange(db.AttemptQuestions);
        db.Attempts.RemoveRange(db.Attempts);
        db.Enrollments.RemoveRange(db.Enrollments);
        db.ExamQuestions.RemoveRange(db.ExamQuestions);
        db.Exams.RemoveRange(db.Exams);
        db.QuestionOptions.RemoveRange(db.QuestionOptions);
        db.Questions.RemoveRange(db.Questions);
        db.Categories.RemoveRange(db.Categories);
        db.UserPreferences.RemoveRange(db.UserPreferences);
        db.RefreshTokens.RemoveRange(db.RefreshTokens);
        db.AdminAuditLogs.RemoveRange(db.AdminAuditLogs);
        db.ExamAuditLogs.RemoveRange(db.ExamAuditLogs);
        db.Users.RemoveRange(db.Users);
        await db.SaveChangesAsync(ct);
    }
}
