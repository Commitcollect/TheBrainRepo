namespace TutoringApi.Configuration;

public sealed class BffSessionOptions
{
    public const string SectionName = "Session";

    public string CookieName { get; init; } = string.Empty;
    public int TtlDays { get; init; }
}
