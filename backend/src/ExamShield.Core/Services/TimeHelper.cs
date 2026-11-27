namespace ExamShield.Core.Services;

public static class TimeHelper
{
    private static readonly TimeZoneInfo PktZone = ResolvePktZone();

    private static TimeZoneInfo ResolvePktZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Pakistan Standard Time");
        }
        catch
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById("Asia/Karachi");
            }
            catch
            {
                return TimeZoneInfo.CreateCustomTimeZone("PKT", TimeSpan.FromHours(5), "PKT", "PKT");
            }
        }
    }

    public static (DateTime StartUtc, DateTime EndUtc) GetKarachiDayBoundsUtc(DateTime utcNow)
    {
        var pktNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc), PktZone);
        var startLocal = new DateTime(pktNow.Year, pktNow.Month, pktNow.Day, 0, 0, 0, DateTimeKind.Unspecified);
        var endLocal = startLocal.AddDays(1);
        return (
            TimeZoneInfo.ConvertTimeToUtc(startLocal, PktZone),
            TimeZoneInfo.ConvertTimeToUtc(endLocal, PktZone)
        );
    }

    public static string FormatPktDateTime(DateTime utc)
    {
        var pkt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), PktZone);
        return pkt.ToString("dd MMM yyyy, hh:mm tt") + " PKT";
    }
}
