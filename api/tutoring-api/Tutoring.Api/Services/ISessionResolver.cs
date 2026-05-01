namespace TutoringApi.Services;

public interface ISessionResolver
{
    Task<SessionRecord?> ResolveAsync(HttpContext httpContext, CancellationToken ct = default);
}
