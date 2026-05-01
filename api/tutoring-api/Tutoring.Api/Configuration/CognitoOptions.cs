namespace TutoringApi.Configuration;

public sealed class CognitoOptions
{
    public const string SectionName = "Cognito";

    public string AuthorizeUrl { get; init; } = string.Empty;
    public string TokenEndpoint { get; init; } = string.Empty;
    public string? LogoutUrl { get; init; }
    public string ClientId { get; init; } = string.Empty;
    public string RedirectUri { get; init; } = string.Empty;
}
