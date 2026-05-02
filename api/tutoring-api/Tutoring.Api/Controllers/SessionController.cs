using Microsoft.AspNetCore.Mvc;
using TutoringApi.Services;

namespace TutoringApi.Controllers;

[ApiController]
[Route("session")]
public sealed class SessionController : ControllerBase
{
    private readonly ISessionResolver _sessionResolver;
    private readonly ILogger<SessionController> _logger;

    public SessionController(
        ISessionResolver sessionResolver,
        ILogger<SessionController> logger)
    {
        _sessionResolver = sessionResolver;
        _logger = logger;
    }

    [HttpGet]
    [HttpGet("/api/session")]
    [HttpGet("/api/me")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetCurrentSession(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);

        if (session is null)
        {
            _logger.LogInformation("GET /session rejected because the request has no valid app session.");
            return Unauthorized();
        }

        return Ok(new
        {
            session.UserId,
            Email = session.Email ?? string.Empty,
            Role = session.Role ?? string.Empty
        });
    }
}
