using Microsoft.AspNetCore.Mvc;
using TutoringApi.Contracts.Tokens;
using TutoringApi.Domain;
using TutoringApi.Repositories;
using TutoringApi.Services;
using TutoringApi.Services.Tokens;

namespace TutoringApi.Controllers;

[ApiController]
public sealed class TokenSystemController : ControllerBase
{
    private readonly ISessionResolver _sessionResolver;
    private readonly ITokenLedgerRepository _tokenLedgerRepository;
    private readonly ITutorPricingRepository _pricingRepository;
    private readonly ITokenBalanceService _tokenBalanceService;
    private readonly ITutorEarningsService _earningsService;

    public TokenSystemController(
        ISessionResolver sessionResolver,
        ITokenLedgerRepository tokenLedgerRepository,
        ITutorPricingRepository pricingRepository,
        ITokenBalanceService tokenBalanceService,
        ITutorEarningsService earningsService)
    {
        _sessionResolver = sessionResolver;
        _tokenLedgerRepository = tokenLedgerRepository;
        _pricingRepository = pricingRepository;
        _tokenBalanceService = tokenBalanceService;
        _earningsService = earningsService;
    }

    [HttpPost("api/admin/tutors/{tutorId}/pricing")]
    public async Task<IActionResult> UpsertPricing(string tutorId, [FromBody] UpsertTutorPricingRequest request, CancellationToken cancellationToken)
    {
        var session = await RequireAdminAsync(cancellationToken);
        if (session is null) return Unauthorized();

        var existing = await _pricingRepository.GetAsync(tutorId, request.SubjectId, request.YearLevel, request.SessionType, request.DurationMinutes, cancellationToken);
        var pricing = TokenValidation.BuildPricing(tutorId, request, existing);
        return Ok(ToPricingResponse(await _pricingRepository.UpsertAsync(pricing, cancellationToken)));
    }

    [HttpGet("api/tutors/{tutorId}/pricing")]
    public async Task<IActionResult> ListPublicPricing(string tutorId, CancellationToken cancellationToken)
    {
        var pricing = await _pricingRepository.ListAsync(tutorId, includeInactive: false, cancellationToken);
        return Ok(pricing.Select(ToPricingResponse));
    }

    [HttpGet("api/admin/tutors/{tutorId}/pricing")]
    public async Task<IActionResult> ListAdminPricing(string tutorId, [FromQuery] bool includeInactive, CancellationToken cancellationToken)
    {
        var session = await RequireAdminAsync(cancellationToken);
        if (session is null) return Unauthorized();

        var pricing = await _pricingRepository.ListAsync(tutorId, includeInactive, cancellationToken);
        return Ok(pricing.Select(ToPricingResponse));
    }

    [HttpGet("api/me/tokens")]
    public async Task<IActionResult> GetMyTokenSummary(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null) return Unauthorized();

        var summary = await _tokenBalanceService.GetSummaryAsync(session.UserId, cancellationToken);
        return Ok(new StudentTokenSummaryResponse(summary.StudentId, summary.AvailableTokens, summary.HeldTokens, summary.LifetimePurchasedTokens, summary.LifetimeSpentTokens));
    }

    [HttpPost("api/admin/students/{studentId}/tokens/credit")]
    public async Task<IActionResult> CreditStudentTokens(string studentId, [FromBody] AdminCreditTokensRequest request, CancellationToken cancellationToken)
    {
        var session = await RequireAdminAsync(cancellationToken);
        if (session is null) return Unauthorized();
        if (request.TokenAmount <= 0) return BadRequest("tokenAmount must be positive.");
        if (string.IsNullOrWhiteSpace(request.Description)) return BadRequest("description is required.");

        var (entry, summary) = await _tokenLedgerRepository.AdminCreditAsync(studentId, request.TokenAmount, request.Description.Trim(), session.UserId, cancellationToken);
        return Ok(new AdminCreditTokensResponse(entry.LedgerEntryId, studentId, entry.TokenAmount, summary.AvailableTokens));
    }

    [HttpGet("api/me/tokens/ledger")]
    public async Task<IActionResult> GetMyLedger(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null) return Unauthorized();

        var entries = await _tokenLedgerRepository.GetStudentLedgerAsync(session.UserId, 100, cancellationToken);
        return Ok(entries.Select(ToTokenResponse));
    }

    [HttpGet("api/admin/students/{studentId}/tokens/ledger")]
    public async Task<IActionResult> GetStudentLedger(string studentId, CancellationToken cancellationToken)
    {
        var session = await RequireAdminAsync(cancellationToken);
        if (session is null) return Unauthorized();

        var entries = await _tokenLedgerRepository.GetStudentLedgerAsync(studentId, 100, cancellationToken);
        return Ok(entries.Select(ToTokenResponse));
    }

    [HttpGet("api/tutors/me/earnings")]
    public async Task<IActionResult> GetMyEarnings(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null) return Unauthorized();

        var summary = await _earningsService.GetSummaryAsync(session.UserId, cancellationToken);
        return Ok(new TutorEarningsSummaryResponse(summary.TutorId, summary.PayableTokens, summary.EstimatedPayoutCents, summary.Currency, summary.PaidTokens, summary.PendingSessionCount));
    }

    [HttpGet("api/tutors/me/earnings/ledger")]
    public async Task<IActionResult> GetMyEarningsLedger(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null) return Unauthorized();

        var entries = await _earningsService.GetLedgerAsync(session.UserId, 100, cancellationToken);
        return Ok(entries.Select(ToEarningResponse));
    }

    [HttpGet("api/admin/tutors/{tutorId}/earnings")]
    public async Task<IActionResult> GetTutorEarnings(string tutorId, CancellationToken cancellationToken)
    {
        var session = await RequireAdminAsync(cancellationToken);
        if (session is null) return Unauthorized();

        var summary = await _earningsService.GetSummaryAsync(tutorId, cancellationToken);
        return Ok(new TutorEarningsSummaryResponse(summary.TutorId, summary.PayableTokens, summary.EstimatedPayoutCents, summary.Currency, summary.PaidTokens, summary.PendingSessionCount));
    }

    private async Task<SessionRecord?> RequireAdminAsync(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null) return null;
        return string.Equals(session.Role, "ADMIN", StringComparison.OrdinalIgnoreCase)
            || string.Equals(session.Role, "Admin", StringComparison.OrdinalIgnoreCase)
            ? session
            : null;
    }

    private static TutorPricingResponse ToPricingResponse(TutorSubjectPricing pricing) =>
        new(pricing.PricingId, pricing.TutorId, pricing.SubjectId, pricing.SubjectName, pricing.YearLevel, pricing.SessionType,
            pricing.DurationMinutes, pricing.StudentTokenPrice, pricing.TutorPayoutTokens, pricing.PlatformFeeTokens, pricing.IsActive);

    private static TokenLedgerEntryResponse ToTokenResponse(TokenLedgerEntry entry) =>
        new(entry.LedgerEntryId, entry.StudentId, entry.TutorId, entry.BookingId, entry.EntryType, entry.TokenAmount, entry.Status, entry.Description, entry.CreatedAtUtc);

    private static TutorEarningsLedgerEntryResponse ToEarningResponse(TutorEarningsLedgerEntry entry) =>
        new(entry.EarningEntryId, entry.TutorId, entry.StudentId, entry.BookingId, entry.EntryType, entry.EarnedTokens,
            entry.PayoutRateCentsPerToken, entry.EstimatedPayoutCents, entry.Currency, entry.Status, entry.CreatedAtUtc);
}
