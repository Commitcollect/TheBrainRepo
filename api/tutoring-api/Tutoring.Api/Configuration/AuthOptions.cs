namespace TutoringApi.Configuration;

public sealed class AuthOptions
{
    public const string SectionName = "Auth";

    public string CookieName { get; set; } = "tutoring_session";
    public string? CookieDomain { get; set; }
    public int SessionDays { get; set; } = 30;
}
