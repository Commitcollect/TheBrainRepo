using System.ComponentModel.DataAnnotations;

namespace TutoringApi.Contracts.Tokens;

public sealed record UpsertTutorPricingRequest(
    [Required] string SubjectId,
    [Required] string SubjectName,
    [Required] string YearLevel,
    [Required] string SessionType,
    [Range(1, int.MaxValue)] int DurationMinutes,
    [Range(1, int.MaxValue)] int StudentTokenPrice,
    [Range(0, int.MaxValue)] int TutorPayoutTokens,
    [Range(0, int.MaxValue)] int PlatformFeeTokens,
    bool IsActive);

public sealed record TutorPricingResponse(
    string PricingId,
    string TutorId,
    string SubjectId,
    string SubjectName,
    string YearLevel,
    string SessionType,
    int DurationMinutes,
    int StudentTokenPrice,
    int TutorPayoutTokens,
    int PlatformFeeTokens,
    bool IsActive);

public sealed record StudentTokenSummaryResponse(
    string StudentId,
    int AvailableTokens,
    int HeldTokens,
    int LifetimePurchasedTokens,
    int LifetimeSpentTokens);

public sealed record AdminCreditTokensRequest(
    [Range(1, int.MaxValue)] int TokenAmount,
    [Required] string Description);

public sealed record AdminCreditTokensResponse(
    string LedgerEntryId,
    string StudentId,
    int TokenAmount,
    int AvailableTokens);

public sealed record TokenLedgerEntryResponse(
    string LedgerEntryId,
    string StudentId,
    string? TutorId,
    string? BookingId,
    string EntryType,
    int TokenAmount,
    string Status,
    string Description,
    DateTimeOffset CreatedAtUtc);

public sealed record CompleteBookingResponse(
    string BookingId,
    string Status,
    int StudentTokensSpent,
    int TutorEarnedTokens,
    int PlatformFeeTokens);

public sealed record CancelBookingTokenResponse(
    string BookingId,
    string Status,
    string TokenStatus,
    int StudentTokensReturned,
    int StudentTokensForfeited);

public sealed record TutorEarningsSummaryResponse(
    string TutorId,
    int PayableTokens,
    int EstimatedPayoutCents,
    string Currency,
    int PaidTokens,
    int PendingSessionCount);

public sealed record TutorEarningsLedgerEntryResponse(
    string EarningEntryId,
    string TutorId,
    string StudentId,
    string BookingId,
    string EntryType,
    int EarnedTokens,
    int PayoutRateCentsPerToken,
    int EstimatedPayoutCents,
    string Currency,
    string Status,
    DateTimeOffset CreatedAtUtc);
