namespace TutoringApi.Services;

public sealed record SessionRecord(
    string SessionId,
    string UserId,
    string? Email,
    long ExpiresAtUtc);
