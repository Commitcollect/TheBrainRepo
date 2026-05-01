using TutoringApi.Models;
using TutoringApi.Repositories;

namespace TutoringApi.Services;

public sealed class SessionService : ISessionService
{
    private readonly IIdentityRepository _identityRepository;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<SessionService> _logger;

    public SessionService(
        IIdentityRepository identityRepository,
        TimeProvider timeProvider,
        ILogger<SessionService> logger)
    {
        _identityRepository = identityRepository;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    public async Task<CurrentSessionResponse?> GetCurrentSessionAsync(
        string sessionId,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(sessionId))
        {
            return null;
        }

        var session = await _identityRepository.GetSessionAsync(sessionId, cancellationToken);

        if (session is null)
        {
            _logger.LogInformation("Session lookup failed because the session item was missing.");
            return null;
        }

        if (!HasRequiredIdentityFields(session))
        {
            _logger.LogWarning("Session {SessionKey} is missing required identity fields.", ToLogKey(session.SessionId));
            return null;
        }

        if (!session.IsActive || session.IsRevoked)
        {
            _logger.LogInformation(
                "Session {SessionKey} is not usable. IsActive={IsActive}, IsRevoked={IsRevoked}.",
                ToLogKey(session.SessionId),
                session.IsActive,
                session.IsRevoked);
            return null;
        }

        var now = _timeProvider.GetUtcNow();

        if (session.ExpiresAtUtc <= now)
        {
            _logger.LogInformation(
                "Session {SessionKey} expired at {SessionExpiresAtUtc}.",
                ToLogKey(session.SessionId),
                session.ExpiresAtUtc);
            return null;
        }

        return ToResponse(session);
    }

    private static bool HasRequiredIdentityFields(IdentitySessionRecord session)
    {
        return !string.IsNullOrWhiteSpace(session.UserId)
            && !string.IsNullOrWhiteSpace(session.ActorType)
            && !string.IsNullOrWhiteSpace(session.ActorId);
    }

    private static CurrentSessionResponse ToResponse(IdentitySessionRecord session)
    {
        return new CurrentSessionResponse(
            IsAuthenticated: true,
            UserId: session.UserId,
            ActorType: session.ActorType,
            ActorId: session.ActorId,
            Email: session.Email,
            Roles: session.Roles,
            SessionExpiresAtUtc: session.ExpiresAtUtc);
    }

    private static string ToLogKey(string sessionId)
    {
        if (sessionId.Length <= 8)
        {
            return "***";
        }

        return $"***{sessionId[^8..]}";
    }
}
