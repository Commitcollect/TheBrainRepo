using System.ComponentModel.DataAnnotations;

namespace TutoringApi.Contracts;

public sealed record CreateTutoringRequest(
    [Required] string TutorUserId,
    [Required] string ServiceId,
    [Required] string SubjectId,
    [Required] DateTimeOffset StartAtUtc,
    [Required] DateTimeOffset EndAtUtc,
    string? Timezone,
    string? StudentMessage,
    string? StudentEmail,
    string? StudentName,
    string? TutorEmail,
    string? TutorName,
    string? SubjectName);

public sealed record CreateTutoringRequestResponse(
    string BookingId,
    string Status,
    string Message);

public sealed record RespondToBookingRequest(
    [Required] string Token,
    [Required] string Decision,
    string? DeclineReason);

public sealed record BookingResponseResult(
    string BookingId,
    string Status,
    string? GoogleMeetUrl,
    string? CalendarEventId);
