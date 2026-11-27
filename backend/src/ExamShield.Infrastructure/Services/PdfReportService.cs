using ExamShield.Core.Interfaces;
using ExamShield.Core.Services;
using QRCoder;
using QuestPDF.Fluent;
using QuestPDF.Helpers;
using QuestPDF.Infrastructure;

namespace ExamShield.Infrastructure.Services;

public sealed class PdfReportService : IPdfReportService
{
    static PdfReportService()
    {
        QuestPDF.Settings.License = LicenseType.Community;
    }

    public byte[] GenerateCandidateReportPdf(
        string candidateName,
        string examTitle,
        string examinerName,
        DateTime submittedAtUtc,
        decimal score,
        decimal totalMarks,
        decimal percentage,
        bool passed,
        string verificationCode,
        string verifyUrl,
        IReadOnlyList<(int Order, string Text, decimal Marks, decimal AwardedMarks, bool IsVoided)> questions)
    {
        var qrBytes = GenerateQrPng(verifyUrl);

        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(36);
                page.DefaultTextStyle(x => x.FontSize(10));

                page.Header().Row(row =>
                {
                    row.RelativeItem().Column(col =>
                    {
                        col.Item().Text("ExamShield Official Result Report").FontSize(18).Bold().FontColor("#0F766E");
                        col.Item().Text(examTitle).FontSize(13).SemiBold();
                        col.Item().Text($"Examiner: {examinerName}").FontSize(9).FontColor("#475569");
                    });
                    row.ConstantItem(84).Image(qrBytes);
                });

                page.Content().PaddingVertical(16).Column(col =>
                {
                    col.Spacing(12);

                    col.Item().Border(1).BorderColor("#E2E8F0").Padding(12).Row(row =>
                    {
                        row.RelativeItem().Column(c =>
                        {
                            c.Item().Text($"Candidate: {candidateName}").SemiBold();
                            c.Item().Text($"Submitted: {TimeHelper.FormatPktDateTime(submittedAtUtc)}").FontSize(9);
                            c.Item().Text($"Verification Code: {verificationCode}").FontSize(9).Bold();
                        });
                        row.ConstantItem(140).AlignRight().Column(c =>
                        {
                            c.Item().Text($"{score:0.0} / {totalMarks:0.0}").FontSize(16).Bold();
                            c.Item().Text($"{percentage:0.0}% · {(passed ? "PASSED" : "FAILED")}")
                                .FontSize(10).Bold().FontColor(passed ? "#15803D" : "#B91C1C");
                        });
                    });

                    col.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.ConstantColumn(36);
                            columns.RelativeColumn();
                            columns.ConstantColumn(70);
                            columns.ConstantColumn(70);
                        });

                        table.Header(h =>
                        {
                            h.Cell().Background("#F2F3FF").Padding(6).Text("#").SemiBold();
                            h.Cell().Background("#F2F3FF").Padding(6).Text("Question").SemiBold();
                            h.Cell().Background("#F2F3FF").Padding(6).AlignRight().Text("Max").SemiBold();
                            h.Cell().Background("#F2F3FF").Padding(6).AlignRight().Text("Awarded").SemiBold();
                        });

                        foreach (var q in questions)
                        {
                            var label = q.IsVoided ? $"{q.Text} [VOIDED]" : q.Text;
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).Text($"Q{q.Order}");
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).Text(label);
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).AlignRight().Text($"{q.Marks:0.0}");
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).AlignRight().Text($"{q.AwardedMarks:0.0}");
                        }
                    });
                });

                page.Footer().AlignCenter().Text($"Verify authenticity at {verifyUrl}").FontSize(8).FontColor("#64748B");
            });
        }).GeneratePdf();
    }

    public byte[] GenerateExamSummaryPdf(
        string examTitle,
        DateTime? concludedAtUtc,
        int attemptsCount,
        int enrolledCount,
        decimal averagePercent,
        decimal passRate,
        IReadOnlyList<(int Rank, string Name, string Email, decimal Score, decimal TotalMarks, decimal Percentage, bool Passed)> candidates)
    {
        return Document.Create(container =>
        {
            container.Page(page =>
            {
                page.Size(PageSizes.A4);
                page.Margin(36);
                page.DefaultTextStyle(x => x.FontSize(10));

                page.Header().Column(col =>
                {
                    col.Item().Text("ExamShield Exam Summary Report").FontSize(18).Bold().FontColor("#0F766E");
                    col.Item().Text(examTitle).FontSize(13).SemiBold();
                    if (concludedAtUtc.HasValue)
                        col.Item().Text($"Concluded: {TimeHelper.FormatPktDateTime(concludedAtUtc.Value)}").FontSize(9);
                });

                page.Content().PaddingVertical(14).Column(col =>
                {
                    col.Spacing(12);
                    col.Item().Text($"Attempts: {attemptsCount}/{enrolledCount} · Average: {averagePercent:0.0}% · Pass Rate: {passRate:0.0}%").SemiBold();

                    col.Item().Table(table =>
                    {
                        table.ColumnsDefinition(columns =>
                        {
                            columns.ConstantColumn(36);
                            columns.RelativeColumn();
                            columns.ConstantColumn(70);
                            columns.ConstantColumn(60);
                            columns.ConstantColumn(56);
                        });

                        table.Header(h =>
                        {
                            h.Cell().Background("#F2F3FF").Padding(6).Text("Rank").SemiBold();
                            h.Cell().Background("#F2F3FF").Padding(6).Text("Candidate").SemiBold();
                            h.Cell().Background("#F2F3FF").Padding(6).AlignRight().Text("Score").SemiBold();
                            h.Cell().Background("#F2F3FF").Padding(6).AlignRight().Text("%").SemiBold();
                            h.Cell().Background("#F2F3FF").Padding(6).Text("Status").SemiBold();
                        });

                        foreach (var c in candidates)
                        {
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).Text($"#{c.Rank}");
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).Text($"{c.Name} ({c.Email})");
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).AlignRight().Text($"{c.Score:0.0}/{c.TotalMarks:0.0}");
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).AlignRight().Text($"{c.Percentage:0.0}%");
                            table.Cell().BorderBottom(1).BorderColor("#E2E8F0").Padding(6).Text(c.Passed ? "Pass" : "Fail");
                        }
                    });
                });
            });
        }).GeneratePdf();
    }

    private static byte[] GenerateQrPng(string payload)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(payload, QRCodeGenerator.ECCLevel.M);
        var qr = new PngByteQRCode(data);
        return qr.GetGraphic(6);
    }
}
