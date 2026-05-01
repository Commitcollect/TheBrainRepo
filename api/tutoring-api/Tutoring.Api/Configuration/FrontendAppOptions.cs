namespace TutoringApi.Configuration;

public sealed class FrontendAppOptions
{
    public const string SectionName = "FrontendApp";

    public string BaseUrl { get; init; } = string.Empty;
}
