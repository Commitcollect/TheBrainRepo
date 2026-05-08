using Microsoft.Extensions.Options;
using TutoringApi.Configuration;
using TutoringApi.Domain;

namespace TutoringApi.Services;

public sealed record CalendarBookingResult(string CalendarEventId, string GoogleMeetUrl);

public interface IBookingWorkflowCalendarService
{
    Task<CalendarBookingResult> CreateTutoringSessionAsync(TutoringBooking booking, CancellationToken cancellationToken);
}

public sealed class BookingWorkflowCalendarService(IOptions<GoogleCalendarOptions> options) : IBookingWorkflowCalendarService
{
    private readonly GoogleCalendarOptions _options = options.Value;

    public Task<CalendarBookingResult> CreateTutoringSessionAsync(TutoringBooking booking, CancellationToken cancellationToken)
    {
        if (!_options.Enabled)
        {
            throw new InvalidOperationException("Google Calendar integration is disabled.");
        }

        throw new NotImplementedException("Google Calendar API client is not wired yet. Disable GoogleCalendar__Enabled until credentials and the Google API package are configured.");
    }
}
