using Microsoft.Extensions.Options;
using System.Security.Cryptography;
using System.Text;
using TutoringApi.Configuration;
using TutoringApi.Contracts;
using TutoringApi.Domain;
using TutoringApi.Repositories;

namespace TutoringApi.Services;

public interface ITutoringRequestWorkflowService
{
    Task<CreateTutoringRequestResponse> CreateAsync(SessionRecord session, CreateTutoringRequest request, CancellationToken cancellationToken);
    Task<BookingResponseResult> RespondAsync(string bookingId, RespondToBookingRequest request, CancellationToken cancellationToken);
}

public sealed class TutoringRequestWorkflowService(
    ITutoringBookingWorkflowRepository bookingRepository,
    IUserProfileLookupRepository profileRepository,
    IBookingWorkflowEmailService emailService,
    IBookingWorkflowCalendarService calendarService,
    IOptions<BookingWorkflowOptions> bookingOptions,
    IOptions<GoogleCalendarOptions> calendarOptions) : ITutoringRequestWorkflowService
{
    private const int MaxDeclineReasonLength = 500;
    private readonly BookingWorkflowOptions _bookingOptions = bookingOptions.Value;
    private readonly GoogleCalendarOptions _calendarOptions = calendarOptions.Value;

    public async Task<CreateTutoringRequestResponse> CreateAsync(SessionRecord session, CreateTutoringRequest request, CancellationToken cancellationToken)
    {
        ValidateCreateRequest(request);

        var studentProfile = await profileRepository.GetStudentAsync(session.UserId, cancellationToken);
        var tutorUserId = NormalizeUserId(request.TutorUserId);
        var tutorProfile = await profileRepository.GetTutorAsync(tutorUserId, cancellationToken);

        var studentEmail = FirstNonEmpty(studentProfile?.Email, request.StudentEmail, session.Email)
            ?? throw new InvalidOperationException("Student email is required before a tutoring request can be sent.");
        var tutorEmail = FirstNonEmpty(tutorProfile?.Email, request.TutorEmail)
            ?? throw new InvalidOperationException("Tutor email is required before a tutoring request can be sent.");

        var now = DateTimeOffset.UtcNow;
        var bookingId = Guid.NewGuid().ToString("N");
        var rawToken = GenerateRawToken();
        var expiresAt = now.AddHours(_bookingOptions.TutorResponseTokenTtlHours);

        var booking = new TutoringBooking(
            bookingId,
            session.UserId,
            studentEmail,
            FirstNonEmpty(studentProfile?.DisplayName, request.StudentName) ?? "Student",
            tutorUserId,
            tutorEmail,
            FirstNonEmpty(tutorProfile?.DisplayName, request.TutorName) ?? "Tutor",
            request.ServiceId.Trim(),
            request.SubjectId.Trim(),
            FirstNonEmpty(request.SubjectName) ?? request.SubjectId.Trim(),
            request.StartAtUtc.ToUniversalTime(),
            request.EndAtUtc.ToUniversalTime(),
            FirstNonEmpty(request.Timezone) ?? _bookingOptions.DefaultTimezone,
            0,
            0,
            TutorApprovalStatuses.PendingTutorResponse,
            null,
            null,
            null,
            null,
            string.IsNullOrWhiteSpace(request.StudentMessage) ? null : request.StudentMessage.Trim(),
            now,
            now);

        var token = new BookingActionToken(
            booking.BookingId,
            HashToken(rawToken),
            expiresAt,
            expiresAt.ToUnixTimeSeconds(),
            null,
            null,
            now);

        await bookingRepository.CreatePendingWithTokenAsync(booking, token, cancellationToken);
        await emailService.SendTutorRequestAsync(booking, rawToken, cancellationToken);
        await emailService.SendStudentRequestSentAsync(booking, cancellationToken);

        return new CreateTutoringRequestResponse(booking.BookingId, booking.Status, "Tutoring request sent to tutor.");
    }

    public async Task<BookingResponseResult> RespondAsync(string bookingId, RespondToBookingRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(bookingId)) throw new InvalidOperationException("bookingId is required.");
        if (string.IsNullOrWhiteSpace(request.Token)) throw new InvalidOperationException("token is required.");

        var decision = request.Decision?.Trim().ToLowerInvariant();
        if (decision is not (TutorResponseDecisions.Confirm or TutorResponseDecisions.Deny))
        {
            throw new InvalidOperationException("decision must be confirm or deny.");
        }

        var declineReason = string.IsNullOrWhiteSpace(request.DeclineReason) ? null : request.DeclineReason.Trim();
        if (declineReason?.Length > MaxDeclineReasonLength)
        {
            throw new InvalidOperationException($"declineReason must be {MaxDeclineReasonLength} characters or fewer.");
        }

        var booking = await bookingRepository.GetAsync(bookingId, cancellationToken)
            ?? throw new KeyNotFoundException("Booking was not found.");

        if (booking.Status == TutorApprovalStatuses.Confirmed)
        {
            return new BookingResponseResult(booking.BookingId, booking.Status, booking.GoogleMeetUrl, booking.CalendarEventId);
        }

        if (booking.Status != TutorApprovalStatuses.PendingTutorResponse)
        {
            throw new InvalidOperationException("This tutoring request is no longer awaiting a tutor response.");
        }

        var actionToken = await bookingRepository.GetTutorResponseTokenAsync(bookingId, cancellationToken)
            ?? throw new KeyNotFoundException("Tutor response token was not found.");

        if (actionToken.UsedAtUtc is not null)
        {
            throw new InvalidOperationException("This response link has already been used.");
        }

        var tokenHash = HashToken(request.Token);
        if (!CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(tokenHash), Encoding.UTF8.GetBytes(actionToken.TokenHash)))
        {
            throw new UnauthorizedAccessException("The response link is invalid.");
        }

        var now = DateTimeOffset.UtcNow;
        if (actionToken.ExpiresAtUtc <= now)
        {
            throw new TimeoutException("The response link has expired.");
        }

        if (decision == TutorResponseDecisions.Confirm)
        {
            string? calendarEventId = null;
            string? googleMeetUrl = null;
            if (_calendarOptions.Enabled)
            {
                var calendarResult = await calendarService.CreateTutoringSessionAsync(booking, cancellationToken);
                calendarEventId = calendarResult.CalendarEventId;
                googleMeetUrl = calendarResult.GoogleMeetUrl;
            }

            var updated = await bookingRepository.MarkConfirmedAsync(bookingId, tokenHash, now, calendarEventId, googleMeetUrl, cancellationToken);
            if (!updated)
            {
                var current = await bookingRepository.GetAsync(bookingId, cancellationToken)
                    ?? throw new KeyNotFoundException("Booking was not found.");
                if (current.Status == TutorApprovalStatuses.Confirmed)
                {
                    return new BookingResponseResult(current.BookingId, current.Status, current.GoogleMeetUrl, current.CalendarEventId);
                }
                throw new InvalidOperationException("This response link has already been used.");
            }

            var confirmedBooking = booking with
            {
                Status = TutorApprovalStatuses.Confirmed,
                CalendarEventId = calendarEventId,
                GoogleMeetUrl = googleMeetUrl,
                RespondedAtUtc = now,
                UpdatedAtUtc = now
            };
            await emailService.SendConfirmedAsync(confirmedBooking, cancellationToken);
            return new BookingResponseResult(bookingId, TutorApprovalStatuses.Confirmed, googleMeetUrl, calendarEventId);
        }

        var declined = await bookingRepository.MarkDeclinedAsync(bookingId, tokenHash, now, declineReason, cancellationToken);
        if (!declined)
        {
            throw new InvalidOperationException("This response link has already been used.");
        }

        await emailService.SendDeclinedAsync(booking with
        {
            Status = TutorApprovalStatuses.DeclinedByTutor,
            DeclineReason = declineReason,
            RespondedAtUtc = now,
            UpdatedAtUtc = now
        }, cancellationToken);

        return new BookingResponseResult(bookingId, TutorApprovalStatuses.DeclinedByTutor, null, null);
    }

    private static void ValidateCreateRequest(CreateTutoringRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.TutorUserId)) throw new InvalidOperationException("tutorUserId is required.");
        if (string.IsNullOrWhiteSpace(request.ServiceId)) throw new InvalidOperationException("serviceId is required.");
        if (string.IsNullOrWhiteSpace(request.SubjectId)) throw new InvalidOperationException("subjectId is required.");

        var start = request.StartAtUtc.ToUniversalTime();
        var end = request.EndAtUtc.ToUniversalTime();
        if (start >= end) throw new InvalidOperationException("startAtUtc must be before endAtUtc.");
        if (start <= DateTimeOffset.UtcNow) throw new InvalidOperationException("startAtUtc must not be in the past.");
        if (request.StudentMessage?.Length > 2000) throw new InvalidOperationException("studentMessage must be 2000 characters or fewer.");
    }

    private static string GenerateRawToken()
    {
        Span<byte> bytes = stackalloc byte[32];
        RandomNumberGenerator.Fill(bytes);
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    private static string HashToken(string rawToken)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static string NormalizeUserId(string userId) =>
        userId.StartsWith("USER#", StringComparison.OrdinalIgnoreCase) ? userId["USER#".Length..] : userId.Trim();

    private static string? FirstNonEmpty(params string?[] values) =>
        values.FirstOrDefault(value => !string.IsNullOrWhiteSpace(value))?.Trim();
}
