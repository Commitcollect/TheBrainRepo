namespace TutoringApi.Domain;

public sealed record TutoringBooking(
    string BookingId,
    string StudentUserId,
    string StudentEmail,
    string StudentName,
    string TutorUserId,
    string TutorEmail,
    string TutorName,
    string ServiceId,
    string SubjectId,
    string SubjectName,
    DateTimeOffset StartAtUtc,
    DateTimeOffset EndAtUtc,
    string Timezone,
    int TokenCost,
    int TutorTokenValue,
    string Status,
    string? CalendarEventId,
    string? GoogleMeetUrl,
    string? DeclineReason,
    DateTimeOffset? RespondedAtUtc,
    string? StudentMessage,
    DateTimeOffset CreatedAtUtc,
    DateTimeOffset UpdatedAtUtc);

public sealed record BookingActionToken(
    string BookingId,
    string TokenHash,
    DateTimeOffset ExpiresAtUtc,
    long TtlEpoch,
    DateTimeOffset? UsedAtUtc,
    string? UsedDecision,
    DateTimeOffset CreatedAtUtc);

public sealed record UserProfile(string UserId, string Email, string DisplayName);

public static class TutorApprovalStatuses
{
    public const string PendingTutorResponse = "PENDING_TUTOR_RESPONSE";
    public const string Confirmed = "CONFIRMED";
    public const string DeclinedByTutor = "DECLINED_BY_TUTOR";
}

public static class TutorResponseDecisions
{
    public const string Confirm = "confirm";
    public const string Deny = "deny";
}

public static class BookingEmailTypes
{
    public const string TutorRequest = "TUTOR_REQUEST";
    public const string StudentRequestSent = "STUDENT_REQUEST_SENT";
    public const string StudentConfirmed = "STUDENT_CONFIRMED";
    public const string TutorConfirmed = "TUTOR_CONFIRMED";
    public const string StudentDeclined = "STUDENT_DECLINED";
}
