using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using TutoringApi.Configuration;
using TutoringApi.Contracts;
using TutoringApi.Domain;
using TutoringApi.Services;

namespace TutoringApi.Controllers;

[ApiController]
public sealed class TutoringRequestsController(
    ISessionResolver sessionResolver,
    ITutoringRequestWorkflowService workflowService,
    IOptions<FrontendAppOptions> frontendOptions,
    IConfiguration configuration) : ControllerBase
{
    [HttpPost("api/tutoring-requests")]
    public async Task<IActionResult> Create(CreateTutoringRequest request, CancellationToken cancellationToken)
    {
        var session = await sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        try
        {
            return Ok(await workflowService.CreateAsync(session, request, cancellationToken));
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPost("api/bookings/{bookingId}/respond")]
    public async Task<IActionResult> Respond(string bookingId, RespondToBookingRequest request, CancellationToken cancellationToken)
    {
        try
        {
            return Ok(await workflowService.RespondAsync(bookingId, request, cancellationToken));
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { error = ex.Message });
        }
        catch (TimeoutException ex)
        {
            return StatusCode(StatusCodes.Status410Gone, new { error = ex.Message });
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { error = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return Conflict(new { error = ex.Message });
        }
    }

    [HttpGet("api/bookings/{bookingId}/respond/confirm")]
    public Task<IActionResult> ConfirmFromEmail(string bookingId, [FromQuery] string token, CancellationToken cancellationToken) =>
        RespondFromEmail(bookingId, token, TutorResponseDecisions.Confirm, cancellationToken);

    [HttpGet("api/bookings/{bookingId}/respond/deny")]
    public Task<IActionResult> DenyFromEmail(string bookingId, [FromQuery] string token, CancellationToken cancellationToken) =>
        RespondFromEmail(bookingId, token, TutorResponseDecisions.Deny, cancellationToken);

    private async Task<IActionResult> RespondFromEmail(string bookingId, string token, string decision, CancellationToken cancellationToken)
    {
        var frontendBaseUrl = ResolveFrontendBaseUrl().TrimEnd('/');
        try
        {
            var result = await workflowService.RespondAsync(bookingId, new RespondToBookingRequest(token, decision, null), cancellationToken);
            var status = result.Status == TutorApprovalStatuses.Confirmed ? "confirmed" : "declined";
            return Redirect($"{frontendBaseUrl}/booking-response/success?status={status}");
        }
        catch
        {
            return Redirect($"{frontendBaseUrl}/booking-response/error?reason=expired_or_invalid");
        }
    }

    private string ResolveFrontendBaseUrl() =>
        !string.IsNullOrWhiteSpace(frontendOptions.Value.BaseUrl) ? frontendOptions.Value.BaseUrl : configuration["Frontend:BaseUrl"] ?? string.Empty;
}
