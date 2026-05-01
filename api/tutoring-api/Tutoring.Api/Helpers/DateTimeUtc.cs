namespace TutoringApi.Helpers;

public static class DateTimeUtc
{
    public static long NowUnixSeconds()
    {
        return DateTimeOffset.UtcNow.ToUnixTimeSeconds();
    }

    public static long AddDaysUnixSeconds(int days)
    {
        return DateTimeOffset.UtcNow.AddDays(days).ToUnixTimeSeconds();
    }

    public static string ToIsoUtc(long unixSeconds)
    {
        return DateTimeOffset.FromUnixTimeSeconds(unixSeconds).UtcDateTime.ToString("O");
    }
}
