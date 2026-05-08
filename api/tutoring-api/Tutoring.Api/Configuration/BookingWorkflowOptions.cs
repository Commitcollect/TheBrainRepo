namespace TutoringApi.Configuration;

public sealed class BookingWorkflowOptions
{
    public const string SectionName = "Booking";

    public int TutorResponseTokenTtlHours { get; init; } = 48;
    public string DefaultTimezone { get; init; } = "Australia/Melbourne";
}

public sealed class BackendApiOptions
{
    public const string SectionName = "BackendApi";

    public string BaseUrl { get; init; } = string.Empty;
}

public sealed class EmailOptions
{
    public const string SectionName = "Email";

    public bool Enabled { get; init; }
    public string Provider { get; init; } = "SES";
    public string FromAddress { get; init; } = string.Empty;
    public string FromName { get; init; } = string.Empty;
}

public sealed class AwsSesOptions
{
    public const string SectionName = "AwsSes";

    public string Region { get; init; } = string.Empty;
}

public sealed class GoogleCalendarOptions
{
    public const string SectionName = "GoogleCalendar";

    public bool Enabled { get; init; }
    public string CalendarId { get; init; } = string.Empty;
    public string CredentialsSecretName { get; init; } = string.Empty;
}
