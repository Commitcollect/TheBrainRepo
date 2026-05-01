namespace TutoringApi.Services;

public sealed record CurrentSessionResponse(
    bool IsAuthenticated,
    string UserId,
    string ActorType,
    string ActorId,
    string? Email,
    IReadOnlyList<string> Roles,
    DateTimeOffset SessionExpiresAtUtc);
