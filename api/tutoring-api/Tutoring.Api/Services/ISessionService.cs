namespace TutoringApi.Services;

public interface ISessionService
{
    Task<CurrentSessionResponse?> GetCurrentSessionAsync(string sessionId, CancellationToken cancellationToken);
}
