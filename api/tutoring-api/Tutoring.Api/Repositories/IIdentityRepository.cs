using TutoringApi.Models;

namespace TutoringApi.Repositories;

public interface IIdentityRepository
{
    Task<IdentitySessionRecord?> GetSessionAsync(string sessionId, CancellationToken cancellationToken);
}
