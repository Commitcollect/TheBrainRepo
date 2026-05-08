using Amazon;
using Amazon.SimpleEmailV2;
using Amazon.SimpleEmailV2.Model;
using Microsoft.Extensions.Options;
using TutoringApi.Configuration;
using TutoringApi.Domain;
using TutoringApi.Repositories;

namespace TutoringApi.Services;

public sealed record EmailRecipient(string Email, string? Name = null);
public sealed record EmailMessage(EmailRecipient To, string Subject, string TextBody, string HtmlBody, string EmailType, string BookingId);

public interface IBookingWorkflowEmailService
{
    Task SendTutorRequestAsync(TutoringBooking booking, string rawToken, CancellationToken cancellationToken);
    Task SendStudentRequestSentAsync(TutoringBooking booking, CancellationToken cancellationToken);
    Task SendConfirmedAsync(TutoringBooking booking, CancellationToken cancellationToken);
    Task SendDeclinedAsync(TutoringBooking booking, CancellationToken cancellationToken);
}

public sealed class BookingWorkflowEmailService(
    ITutoringBookingWorkflowRepository repository,
    IOptions<EmailOptions> emailOptions,
    IOptions<AwsSesOptions> sesOptions,
    IOptions<BackendApiOptions> backendOptions,
    IOptions<FrontendAppOptions> frontendOptions,
    IConfiguration configuration,
    ILogger<BookingWorkflowEmailService> logger) : IBookingWorkflowEmailService
{
    private readonly EmailOptions _emailOptions = emailOptions.Value;
    private readonly AwsSesOptions _sesOptions = sesOptions.Value;
    private readonly string _backendBaseUrl = backendOptions.Value.BaseUrl.TrimEnd('/');
    private readonly string _frontendBaseUrl = ResolveFrontendBaseUrl(frontendOptions.Value, configuration).TrimEnd('/');

    public Task SendTutorRequestAsync(TutoringBooking booking, string rawToken, CancellationToken cancellationToken)
    {
        var confirmUrl = $"{_backendBaseUrl}/api/bookings/{booking.BookingId}/respond/confirm?token={Uri.EscapeDataString(rawToken)}";
        var denyUrl = $"{_backendBaseUrl}/api/bookings/{booking.BookingId}/respond/deny?token={Uri.EscapeDataString(rawToken)}";
        var messageLine = string.IsNullOrWhiteSpace(booking.StudentMessage) ? "" : $"<p>Student message: {Html(booking.StudentMessage)}</p>";

        return SendAuditedAsync(new EmailMessage(
            new EmailRecipient(booking.TutorEmail, booking.TutorName),
            $"New tutoring request: {booking.SubjectName}",
            $"New tutoring request from {booking.StudentName} for {booking.SubjectName}.\nTime: {When(booking)}\nConfirm: {confirmUrl}\nDeny: {denyUrl}",
            $"""
            <p>{Html(booking.StudentName)} requested a tutoring session.</p>
            <p><strong>Subject:</strong> {Html(booking.SubjectName)}<br><strong>Time:</strong> {Html(When(booking))}<br><strong>Duration:</strong> {Duration(booking)} minutes</p>
            {messageLine}
            <p><a href="{confirmUrl}">Confirm</a> | <a href="{denyUrl}">Deny</a></p>
            """,
            BookingEmailTypes.TutorRequest,
            booking.BookingId), cancellationToken);
    }

    public Task SendStudentRequestSentAsync(TutoringBooking booking, CancellationToken cancellationToken) =>
        SendAuditedAsync(new EmailMessage(
            new EmailRecipient(booking.StudentEmail, booking.StudentName),
            "Your tutoring request has been sent",
            $"Your tutoring request for {booking.SubjectName} has been sent to {booking.TutorName}.",
            $"<p>Your tutoring request for {Html(booking.SubjectName)} has been sent to {Html(booking.TutorName)}.</p><p>You will receive a confirmation or rebooking email after the tutor responds.</p>",
            BookingEmailTypes.StudentRequestSent,
            booking.BookingId), cancellationToken);

    public async Task SendConfirmedAsync(TutoringBooking booking, CancellationToken cancellationToken)
    {
        var meetText = string.IsNullOrWhiteSpace(booking.GoogleMeetUrl) ? "Calendar and Meet details are pending." : $"Google Meet: {booking.GoogleMeetUrl}";
        var meetHtml = string.IsNullOrWhiteSpace(booking.GoogleMeetUrl) ? "<p>Calendar and Meet details are pending.</p>" : $"""<p><a href="{booking.GoogleMeetUrl}">Join Google Meet</a></p>""";

        await SendAuditedAsync(new EmailMessage(
            new EmailRecipient(booking.StudentEmail, booking.StudentName),
            $"Tutoring session confirmed: {booking.SubjectName}",
            $"Your session with {booking.TutorName} is confirmed.\nSubject: {booking.SubjectName}\nTime: {When(booking)}\nDuration: {Duration(booking)} minutes\n{meetText}",
            $"<p>Your session with {Html(booking.TutorName)} is confirmed.</p><p><strong>Subject:</strong> {Html(booking.SubjectName)}<br><strong>Time:</strong> {Html(When(booking))}<br><strong>Duration:</strong> {Duration(booking)} minutes</p>{meetHtml}",
            BookingEmailTypes.StudentConfirmed,
            booking.BookingId), cancellationToken);

        await SendAuditedAsync(new EmailMessage(
            new EmailRecipient(booking.TutorEmail, booking.TutorName),
            $"Session confirmed with {booking.StudentName}",
            $"Session confirmed with {booking.StudentName}.\nSubject: {booking.SubjectName}\nTime: {When(booking)}\nDuration: {Duration(booking)} minutes\n{meetText}",
            $"<p>Session confirmed with {Html(booking.StudentName)}.</p><p><strong>Subject:</strong> {Html(booking.SubjectName)}<br><strong>Time:</strong> {Html(When(booking))}<br><strong>Duration:</strong> {Duration(booking)} minutes</p>{meetHtml}",
            BookingEmailTypes.TutorConfirmed,
            booking.BookingId), cancellationToken);
    }

    public Task SendDeclinedAsync(TutoringBooking booking, CancellationToken cancellationToken)
    {
        var rebookUrl = $"{_frontendBaseUrl}/booking?subjectId={Uri.EscapeDataString(booking.SubjectId)}&tutorId={Uri.EscapeDataString(booking.TutorUserId)}";
        return SendAuditedAsync(new EmailMessage(
            new EmailRecipient(booking.StudentEmail, booking.StudentName),
            "Please choose another tutoring time",
            $"{booking.TutorName} was not able to accept the requested time. Please choose another time: {rebookUrl}",
            $"<p>{Html(booking.TutorName)} was not able to accept the requested time.</p><p><a href=\"{rebookUrl}\">Choose another time</a></p>",
            BookingEmailTypes.StudentDeclined,
            booking.BookingId), cancellationToken);
    }

    private async Task SendAuditedAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        var provider = _emailOptions.Enabled ? _emailOptions.Provider : "DISABLED";
        await repository.PutEmailAuditAsync(message.BookingId, message.EmailType, message.To.Email, "ATTEMPTED", provider, null, null, cancellationToken);

        if (!_emailOptions.Enabled)
        {
            logger.LogInformation("Email disabled. Skipped {EmailType} for booking {BookingId}.", message.EmailType, message.BookingId);
            await repository.PutEmailAuditAsync(message.BookingId, message.EmailType, message.To.Email, "SENT", provider, null, null, cancellationToken);
            return;
        }

        try
        {
            using var ses = new AmazonSimpleEmailServiceV2Client(RegionEndpoint.GetBySystemName(_sesOptions.Region));
            var response = await ses.SendEmailAsync(new SendEmailRequest
            {
                FromEmailAddress = string.IsNullOrWhiteSpace(_emailOptions.FromName)
                    ? _emailOptions.FromAddress
                    : $"{_emailOptions.FromName} <{_emailOptions.FromAddress}>",
                Destination = new Destination { ToAddresses = [FormatRecipient(message.To)] },
                Content = new EmailContent
                {
                    Simple = new Message
                    {
                        Subject = new Content { Data = message.Subject },
                        Body = new Body
                        {
                            Text = new Content { Data = message.TextBody },
                            Html = new Content { Data = message.HtmlBody }
                        }
                    }
                }
            }, cancellationToken);

            await repository.PutEmailAuditAsync(message.BookingId, message.EmailType, message.To.Email, "SENT", provider, response.MessageId, null, cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to send {EmailType} for booking {BookingId}.", message.EmailType, message.BookingId);
            await repository.PutEmailAuditAsync(message.BookingId, message.EmailType, message.To.Email, "FAILED", provider, null, ex.GetType().Name, cancellationToken);
            throw;
        }
    }

    private static string ResolveFrontendBaseUrl(FrontendAppOptions options, IConfiguration configuration) =>
        !string.IsNullOrWhiteSpace(options.BaseUrl) ? options.BaseUrl : configuration["Frontend:BaseUrl"] ?? string.Empty;

    private static string FormatRecipient(EmailRecipient recipient) =>
        string.IsNullOrWhiteSpace(recipient.Name) ? recipient.Email : $"{recipient.Name} <{recipient.Email}>";

    private static string When(TutoringBooking booking) => $"{booking.StartAtUtc:yyyy-MM-dd HH:mm} UTC ({booking.Timezone})";
    private static int Duration(TutoringBooking booking) => (int)Math.Round((booking.EndAtUtc - booking.StartAtUtc).TotalMinutes);
    private static string Html(string value) => System.Net.WebUtility.HtmlEncode(value);
}
