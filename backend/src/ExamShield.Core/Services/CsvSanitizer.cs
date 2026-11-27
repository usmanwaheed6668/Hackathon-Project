namespace ExamShield.Core.Services;

public static class CsvSanitizer
{
    private static readonly char[] DangerousStarts = ['=', '+', '-', '@', '\t', '\r'];

    public static string SanitizeCell(string? value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        if (DangerousStarts.Contains(value[0]))
        {
            return "'" + value;
        }
        return value;
    }
}
