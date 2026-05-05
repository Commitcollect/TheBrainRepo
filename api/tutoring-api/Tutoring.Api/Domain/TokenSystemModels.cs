namespace TutoringApi.Domain;

public static class TokenEntryTypes
{
    public const string TokenPurchase = "TOKEN_PURCHASE";
    public const string AdminCredit = "ADMIN_CREDIT";
    public const string AdminDebit = "ADMIN_DEBIT";
    public const string BookingHold = "BOOKING_HOLD";
    public const string BookingCapture = "BOOKING_CAPTURE";
    public const string BookingCancelRelease = "BOOKING_CANCEL_RELEASE";
    public const string BookingRefund = "BOOKING_REFUND";
}

public static class TokenLedgerStatuses
{
    public const string Posted = "POSTED";
    public const string Held = "HELD";
    public const string Released = "RELEASED";
    public const string Captured = "CAPTURED";
}

public static class BookingTokenStatuses
{
    public const string Held = "HELD";
    public const string Captured = "CAPTURED";
    public const string Released = "RELEASED";
}

public static class EarningEntryTypes
{
    public const string SessionEarned = "SESSION_EARNED";
    public const string PayoutMarkedPaid = "PAYOUT_MARKED_PAID";
    public const string EarningReversed = "EARNING_REVERSED";
}

public static class EarningStatuses
{
    public const string Payable = "PAYABLE";
    public const string Paid = "PAID";
    public const string Reversed = "REVERSED";
}

public sealed record TokenLedgerEntry(
    string LedgerEntryId,
    string StudentId,
    string? TutorId,
    string? BookingId,
    string EntryType,
    int TokenAmount,
    string Status,
    string Description,
    string? IdempotencyKey,
    DateTimeOffset CreatedAtUtc,
    string? CreatedByUserId,
    IReadOnlyDictionary<string, string>? Context = null);

public sealed record StudentTokenSummary(
    string StudentId,
    int AvailableTokens,
    int HeldTokens,
    int LifetimePurchasedTokens,
    int LifetimeSpentTokens);

public sealed record TutorSubjectPricing(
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
    bool IsActive,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public sealed record TutorEarningsLedgerEntry(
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
    string? IdempotencyKey,
    DateTimeOffset CreatedAtUtc);

public sealed record TutorEarningsSummary(
    string TutorId,
    int PayableTokens,
    int EstimatedPayoutCents,
    string Currency,
    int PaidTokens,
    int PendingSessionCount);
