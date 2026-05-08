using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.Extensions.Options;
using System.Globalization;
using TutoringApi.Configuration;
using TutoringApi.Domain;

namespace TutoringApi.Repositories;

public interface ITutoringBookingWorkflowRepository
{
    Task CreatePendingWithTokenAsync(TutoringBooking booking, BookingActionToken token, CancellationToken cancellationToken);
    Task<TutoringBooking?> GetAsync(string bookingId, CancellationToken cancellationToken);
    Task<BookingActionToken?> GetTutorResponseTokenAsync(string bookingId, CancellationToken cancellationToken);
    Task<bool> MarkConfirmedAsync(string bookingId, string tokenHash, DateTimeOffset now, string? calendarEventId, string? googleMeetUrl, CancellationToken cancellationToken);
    Task<bool> MarkDeclinedAsync(string bookingId, string tokenHash, DateTimeOffset now, string? declineReason, CancellationToken cancellationToken);
    Task PutEmailAuditAsync(string bookingId, string emailType, string recipientEmail, string status, string provider, string? providerMessageId, string? errorMessage, CancellationToken cancellationToken);
}

public sealed class TutoringBookingWorkflowRepository(
    IAmazonDynamoDB dynamoDb,
    IOptions<DynamoDbOptions> options) : ITutoringBookingWorkflowRepository
{
    private readonly DynamoDbOptions _options = options.Value;

    public async Task CreatePendingWithTokenAsync(TutoringBooking booking, BookingActionToken token, CancellationToken cancellationToken)
    {
        await dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest
        {
            TransactItems =
            [
                new TransactWriteItem
                {
                    Put = new Put
                    {
                        TableName = _options.ResolvedBookingsTableName,
                        Item = ToBookingItem(booking),
                        ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)"
                    }
                },
                new TransactWriteItem
                {
                    Put = new Put
                    {
                        TableName = _options.ResolvedBookingsTableName,
                        Item = ToTokenItem(token),
                        ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)"
                    }
                }
            ]
        }, cancellationToken);
    }

    public async Task<TutoringBooking?> GetAsync(string bookingId, CancellationToken cancellationToken)
    {
        var response = await dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = _options.ResolvedBookingsTableName,
            Key = Key(BookingPk(bookingId), "META"),
            ConsistentRead = true
        }, cancellationToken);

        return response.Item.Count == 0 ? null : FromBookingItem(response.Item);
    }

    public async Task<BookingActionToken?> GetTutorResponseTokenAsync(string bookingId, CancellationToken cancellationToken)
    {
        var response = await dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = _options.ResolvedBookingsTableName,
            Key = Key(BookingPk(bookingId), "ACTION_TOKEN#TUTOR_RESPONSE"),
            ConsistentRead = true
        }, cancellationToken);

        return response.Item.Count == 0 ? null : FromTokenItem(response.Item);
    }

    public Task<bool> MarkConfirmedAsync(string bookingId, string tokenHash, DateTimeOffset now, string? calendarEventId, string? googleMeetUrl, CancellationToken cancellationToken) =>
        MarkRespondedAsync(bookingId, tokenHash, now, TutorApprovalStatuses.Confirmed, null, calendarEventId, googleMeetUrl, cancellationToken);

    public Task<bool> MarkDeclinedAsync(string bookingId, string tokenHash, DateTimeOffset now, string? declineReason, CancellationToken cancellationToken) =>
        MarkRespondedAsync(bookingId, tokenHash, now, TutorApprovalStatuses.DeclinedByTutor, declineReason, null, null, cancellationToken);

    public async Task PutEmailAuditAsync(string bookingId, string emailType, string recipientEmail, string status, string provider, string? providerMessageId, string? errorMessage, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var item = new Dictionary<string, AttributeValue>
        {
            ["PK"] = S(BookingPk(bookingId)),
            ["SK"] = S($"EMAIL#{now:O}#{emailType}"),
            ["entityType"] = S("BOOKING_EMAIL_AUDIT"),
            ["bookingId"] = S(bookingId),
            ["emailType"] = S(emailType),
            ["recipientEmail"] = S(recipientEmail),
            ["status"] = S(status),
            ["provider"] = S(provider),
            ["createdAtUtc"] = S(now.ToString("O"))
        };
        AddOptional(item, "providerMessageId", providerMessageId);
        AddOptional(item, "errorMessage", errorMessage);

        await dynamoDb.PutItemAsync(new PutItemRequest
        {
            TableName = _options.ResolvedEmailAuditTableName,
            Item = item
        }, cancellationToken);
    }

    private async Task<bool> MarkRespondedAsync(
        string bookingId,
        string tokenHash,
        DateTimeOffset now,
        string status,
        string? declineReason,
        string? calendarEventId,
        string? googleMeetUrl,
        CancellationToken cancellationToken)
    {
        var values = new Dictionary<string, AttributeValue>
        {
            [":status"] = S(status),
            [":pending"] = S(TutorApprovalStatuses.PendingTutorResponse),
            [":updatedAtUtc"] = S(now.ToString("O")),
            [":respondedAtUtc"] = S(now.ToString("O"))
        };

        var updateExpression = "SET #status = :status, updatedAtUtc = :updatedAtUtc, respondedAtUtc = :respondedAtUtc";
        if (!string.IsNullOrWhiteSpace(declineReason))
        {
            updateExpression += ", declineReason = :declineReason";
            values[":declineReason"] = S(declineReason);
        }
        if (!string.IsNullOrWhiteSpace(calendarEventId))
        {
            updateExpression += ", calendarEventId = :calendarEventId";
            values[":calendarEventId"] = S(calendarEventId);
        }
        if (!string.IsNullOrWhiteSpace(googleMeetUrl))
        {
            updateExpression += ", googleMeetUrl = :googleMeetUrl";
            values[":googleMeetUrl"] = S(googleMeetUrl);
        }

        try
        {
            await dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest
            {
                TransactItems =
                [
                    new TransactWriteItem
                    {
                        Update = new Update
                        {
                            TableName = _options.ResolvedBookingsTableName,
                            Key = Key(BookingPk(bookingId), "META"),
                            UpdateExpression = updateExpression,
                            ConditionExpression = "#status = :pending",
                            ExpressionAttributeNames = new Dictionary<string, string> { ["#status"] = "status" },
                            ExpressionAttributeValues = values
                        }
                    },
                    new TransactWriteItem
                    {
                        Update = new Update
                        {
                            TableName = _options.ResolvedBookingsTableName,
                            Key = Key(BookingPk(bookingId), "ACTION_TOKEN#TUTOR_RESPONSE"),
                            UpdateExpression = "SET usedAtUtc = :usedAtUtc, usedDecision = :decision",
                            ConditionExpression = "tokenHash = :tokenHash AND attribute_not_exists(usedAtUtc)",
                            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
                            {
                                [":usedAtUtc"] = S(now.ToString("O")),
                                [":decision"] = S(status == TutorApprovalStatuses.Confirmed ? TutorResponseDecisions.Confirm : TutorResponseDecisions.Deny),
                                [":tokenHash"] = S(tokenHash)
                            }
                        }
                    }
                ]
            }, cancellationToken);

            return true;
        }
        catch (TransactionCanceledException)
        {
            return false;
        }
    }

    private static Dictionary<string, AttributeValue> ToBookingItem(TutoringBooking booking)
    {
        var item = new Dictionary<string, AttributeValue>
        {
            ["PK"] = S(BookingPk(booking.BookingId)),
            ["SK"] = S("META"),
            ["entityType"] = S("TUTORING_BOOKING"),
            ["bookingId"] = S(booking.BookingId),
            ["studentUserId"] = S(booking.StudentUserId),
            ["studentEmail"] = S(booking.StudentEmail),
            ["studentName"] = S(booking.StudentName),
            ["tutorUserId"] = S(booking.TutorUserId),
            ["tutorEmail"] = S(booking.TutorEmail),
            ["tutorName"] = S(booking.TutorName),
            ["serviceId"] = S(booking.ServiceId),
            ["subjectId"] = S(booking.SubjectId),
            ["subjectName"] = S(booking.SubjectName),
            ["startAtUtc"] = S(booking.StartAtUtc.ToString("O")),
            ["endAtUtc"] = S(booking.EndAtUtc.ToString("O")),
            ["timezone"] = S(booking.Timezone),
            ["tokenCost"] = N(booking.TokenCost),
            ["tutorTokenValue"] = N(booking.TutorTokenValue),
            ["status"] = S(booking.Status),
            ["createdAtUtc"] = S(booking.CreatedAtUtc.ToString("O")),
            ["updatedAtUtc"] = S(booking.UpdatedAtUtc.ToString("O"))
        };

        AddOptional(item, "calendarEventId", booking.CalendarEventId);
        AddOptional(item, "googleMeetUrl", booking.GoogleMeetUrl);
        AddOptional(item, "declineReason", booking.DeclineReason);
        AddOptional(item, "respondedAtUtc", booking.RespondedAtUtc?.ToString("O"));
        AddOptional(item, "studentMessage", booking.StudentMessage);
        return item;
    }

    private static Dictionary<string, AttributeValue> ToTokenItem(BookingActionToken token)
    {
        var item = new Dictionary<string, AttributeValue>
        {
            ["PK"] = S(BookingPk(token.BookingId)),
            ["SK"] = S("ACTION_TOKEN#TUTOR_RESPONSE"),
            ["entityType"] = S("BOOKING_ACTION_TOKEN"),
            ["bookingId"] = S(token.BookingId),
            ["purpose"] = S("TUTOR_RESPONSE"),
            ["tokenHash"] = S(token.TokenHash),
            ["expiresAtUtc"] = S(token.ExpiresAtUtc.ToString("O")),
            ["ttlEpoch"] = N(token.TtlEpoch),
            ["createdAtUtc"] = S(token.CreatedAtUtc.ToString("O"))
        };

        AddOptional(item, "usedAtUtc", token.UsedAtUtc?.ToString("O"));
        AddOptional(item, "usedDecision", token.UsedDecision);
        return item;
    }

    private static TutoringBooking FromBookingItem(IReadOnlyDictionary<string, AttributeValue> item) => new(
        ReadString(item, "bookingId") ?? string.Empty,
        ReadString(item, "studentUserId") ?? string.Empty,
        ReadString(item, "studentEmail") ?? string.Empty,
        ReadString(item, "studentName") ?? string.Empty,
        ReadString(item, "tutorUserId") ?? string.Empty,
        ReadString(item, "tutorEmail") ?? string.Empty,
        ReadString(item, "tutorName") ?? string.Empty,
        ReadString(item, "serviceId") ?? string.Empty,
        ReadString(item, "subjectId") ?? string.Empty,
        ReadString(item, "subjectName") ?? string.Empty,
        DateTimeOffset.Parse(ReadString(item, "startAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture),
        DateTimeOffset.Parse(ReadString(item, "endAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture),
        ReadString(item, "timezone") ?? "Australia/Melbourne",
        ReadInt(item, "tokenCost"),
        ReadInt(item, "tutorTokenValue"),
        ReadString(item, "status") ?? string.Empty,
        ReadString(item, "calendarEventId"),
        ReadString(item, "googleMeetUrl"),
        ReadString(item, "declineReason"),
        ReadString(item, "respondedAtUtc") is { } respondedAt ? DateTimeOffset.Parse(respondedAt, CultureInfo.InvariantCulture) : null,
        ReadString(item, "studentMessage"),
        DateTimeOffset.Parse(ReadString(item, "createdAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture),
        DateTimeOffset.Parse(ReadString(item, "updatedAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture));

    private static BookingActionToken FromTokenItem(IReadOnlyDictionary<string, AttributeValue> item) => new(
        ReadString(item, "bookingId") ?? string.Empty,
        ReadString(item, "tokenHash") ?? string.Empty,
        DateTimeOffset.Parse(ReadString(item, "expiresAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture),
        ReadLong(item, "ttlEpoch"),
        ReadString(item, "usedAtUtc") is { } usedAt ? DateTimeOffset.Parse(usedAt, CultureInfo.InvariantCulture) : null,
        ReadString(item, "usedDecision"),
        DateTimeOffset.Parse(ReadString(item, "createdAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture));

    private static string BookingPk(string bookingId) => $"BOOKING#{bookingId}";
    private static AttributeValue S(string value) => new() { S = value };
    private static AttributeValue N(int value) => new() { N = value.ToString(CultureInfo.InvariantCulture) };
    private static AttributeValue N(long value) => new() { N = value.ToString(CultureInfo.InvariantCulture) };

    private static Dictionary<string, AttributeValue> Key(string pk, string sk) => new()
    {
        ["PK"] = S(pk),
        ["SK"] = S(sk)
    };

    private static void AddOptional(Dictionary<string, AttributeValue> item, string name, string? value)
    {
        if (!string.IsNullOrWhiteSpace(value))
        {
            item[name] = S(value);
        }
    }

    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue> item, string name) =>
        item.TryGetValue(name, out var value) && !string.IsNullOrWhiteSpace(value.S) ? value.S : null;

    private static int ReadInt(IReadOnlyDictionary<string, AttributeValue> item, string name) =>
        item.TryGetValue(name, out var value) && int.TryParse(value.N, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) ? parsed : 0;

    private static long ReadLong(IReadOnlyDictionary<string, AttributeValue> item, string name) =>
        item.TryGetValue(name, out var value) && long.TryParse(value.N, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) ? parsed : 0;
}
