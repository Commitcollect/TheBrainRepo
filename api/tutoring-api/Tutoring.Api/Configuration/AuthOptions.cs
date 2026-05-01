namespace TutoringApi.Configuration;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public string CookieName { get; init; } = "tutoring_session";
    public string? CookieDomain { get; init; }
    public int SessionDays { get; init; } = 30;
}
