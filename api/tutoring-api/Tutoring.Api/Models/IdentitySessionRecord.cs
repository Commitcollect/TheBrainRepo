namespace TutoringApi.Models;

public sealed record IdentitySessionRecord(
    string SessionId,
    string UserId,
    string ActorType,
    string ActorId,
    string? Email,
    IReadOnlyList<string> Roles,
    DateTimeOffset ExpiresAtUtc,
    bool IsActive,
    bool IsRevoked);
