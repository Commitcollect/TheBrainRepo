using Amazon.DynamoDBv2.Model;
using System.Globalization;
using TutoringApi.Domain;
using TutoringApi.Repositories;

namespace TutoringApi.Services.Tokens;

public interface IBookingTokenService
{
    Task<TutorSubjectPricing> RequireActivePricingAsync(string tutorId, string subjectId, string yearLevel, string sessionType, int durationMinutes, CancellationToken cancellationToken);
    IReadOnlyDictionary<string, AttributeValue> BuildPricingSnapshotAttributes(TutorSubjectPricing pricing, string holdLedgerEntryId);
    IReadOnlyList<TransactWriteItem> BuildHoldWrites(string studentId, string tutorId, string bookingId, TutorSubjectPricing pricing, string holdLedgerEntryId, DateTimeOffset now);
    IReadOnlyList<TransactWriteItem> BuildCaptureWrites(IReadOnlyDictionary<string, AttributeValue> bookingItem, string captureLedgerEntryId, string earningEntryId, DateTimeOffset now);
    IReadOnlyList<TransactWriteItem> BuildReleaseWrites(IReadOnlyDictionary<string, AttributeValue> bookingItem, string releaseLedgerEntryId, DateTimeOffset now, int? refundTokenAmount = null);
}

public sealed class BookingTokenService : IBookingTokenService
{
    private const int PayoutRateCentsPerToken = 100;
    private readonly ITutorPricingRepository _pricingRepository;
    private readonly string _tokenLedgerTableName;
    private readonly string _earningsLedgerTableName;

    public BookingTokenService(ITutorPricingRepository pricingRepository, Microsoft.Extensions.Options.IOptions<Configuration.DynamoDbOptions> options)
    {
        _pricingRepository = pricingRepository;
        _tokenLedgerTableName = options.Value.TokenLedgerTableName ?? string.Empty;
        _earningsLedgerTableName = options.Value.ResolvedTutorEarningsLedgerTableName;
    }

    public async Task<TutorSubjectPricing> RequireActivePricingAsync(string tutorId, string subjectId, string yearLevel, string sessionType, int durationMinutes, CancellationToken cancellationToken)
    {
        var pricing = await _pricingRepository.GetAsync(tutorId, subjectId, yearLevel, sessionType, durationMinutes, cancellationToken)
            ?? throw new InvalidOperationException("No pricing row exists for the selected tutor, subject, year level, session type, and duration.");

        if (!pricing.IsActive)
        {
            throw new InvalidOperationException("Selected pricing is inactive.");
        }

        return pricing;
    }

    public IReadOnlyDictionary<string, AttributeValue> BuildPricingSnapshotAttributes(TutorSubjectPricing pricing, string holdLedgerEntryId) => new Dictionary<string, AttributeValue>
    {
        ["pricingId"] = S(pricing.PricingId),
        ["sessionType"] = S(pricing.SessionType),
        ["studentTokenPrice"] = N(pricing.StudentTokenPrice),
        ["tutorPayoutTokens"] = N(pricing.TutorPayoutTokens),
        ["platformFeeTokens"] = N(pricing.PlatformFeeTokens),
        ["tokenStatus"] = S(BookingTokenStatuses.Held),
        ["tokenHoldLedgerEntryId"] = S(holdLedgerEntryId),
        ["pricingSnapshot"] = new()
        {
            M = new Dictionary<string, AttributeValue>
            {
                ["pricingId"] = S(pricing.PricingId),
                ["subjectId"] = S(pricing.SubjectId),
                ["subjectName"] = S(pricing.SubjectName),
                ["yearLevel"] = S(pricing.YearLevel),
                ["sessionType"] = S(pricing.SessionType),
                ["durationMinutes"] = N(pricing.DurationMinutes),
                ["studentTokenPrice"] = N(pricing.StudentTokenPrice),
                ["tutorPayoutTokens"] = N(pricing.TutorPayoutTokens),
                ["platformFeeTokens"] = N(pricing.PlatformFeeTokens),
                ["pricingUpdatedAtUtc"] = S(pricing.UpdatedAtUtc.ToString("O", CultureInfo.InvariantCulture))
            }
        }
    };

    public IReadOnlyList<TransactWriteItem> BuildHoldWrites(string studentId, string tutorId, string bookingId, TutorSubjectPricing pricing, string holdLedgerEntryId, DateTimeOffset now)
    {
        var holdEntry = new TokenLedgerEntry(holdLedgerEntryId, studentId, tutorId, bookingId, TokenEntryTypes.BookingHold,
            -pricing.StudentTokenPrice, TokenLedgerStatuses.Held, $"Token hold for booking {bookingId}",
            $"booking-hold:{bookingId}", now, studentId, BuildContext(pricing));

        return
        [
            new TransactWriteItem
            {
                Put = new Put
                {
                    TableName = RequireTokenLedgerTableName(),
                    Item = DynamoTokenLedgerRepository.TokenToItem(holdEntry),
                    ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)"
                }
            },
            new TransactWriteItem
            {
                Update = new Update
                {
                    TableName = RequireTokenLedgerTableName(),
                    Key = Key(TokensRepositoryKeys.StudentPk(studentId), TokensRepositoryKeys.SummarySk()),
                    UpdateExpression = "SET entityType = :entityType, studentId = :studentId, updatedAtUtc = :updatedAtUtc ADD availableTokens :negativePrice, heldTokens :price, lifetimePurchasedTokens :zero, lifetimeSpentTokens :zero",
                    ConditionExpression = "availableTokens >= :price",
                    ExpressionAttributeValues = new Dictionary<string, AttributeValue>
                    {
                        [":entityType"] = S("STUDENT_TOKEN_SUMMARY"),
                        [":studentId"] = S(studentId),
                        [":updatedAtUtc"] = S(now.ToString("O", CultureInfo.InvariantCulture)),
                        [":negativePrice"] = N(-pricing.StudentTokenPrice),
                        [":price"] = N(pricing.StudentTokenPrice),
                        [":zero"] = N(0)
                    }
                }
            }
        ];
    }

    public IReadOnlyList<TransactWriteItem> BuildCaptureWrites(IReadOnlyDictionary<string, AttributeValue> bookingItem, string captureLedgerEntryId, string earningEntryId, DateTimeOffset now)
    {
        var studentId = ReadString(bookingItem, "studentUserId") ?? string.Empty;
        var tutorId = ReadString(bookingItem, "tutorUserId") ?? string.Empty;
        var bookingId = ReadString(bookingItem, "bookingId") ?? string.Empty;
        var studentTokenPrice = ReadInt(bookingItem, "studentTokenPrice");
        var tutorPayoutTokens = ReadInt(bookingItem, "tutorPayoutTokens");
        var platformFeeTokens = ReadInt(bookingItem, "platformFeeTokens");

        var captureEntry = new TokenLedgerEntry(captureLedgerEntryId, studentId, tutorId, bookingId, TokenEntryTypes.BookingCapture, 0,
            TokenLedgerStatuses.Captured, $"Token capture for completed booking {bookingId}", $"booking-complete:{bookingId}", now, studentId, BuildContext(bookingItem));
        var earningEntry = new TutorEarningsLedgerEntry(earningEntryId, tutorId, studentId, bookingId, EarningEntryTypes.SessionEarned,
            tutorPayoutTokens, PayoutRateCentsPerToken, tutorPayoutTokens * PayoutRateCentsPerToken, "AUD", EarningStatuses.Payable,
            $"booking-complete:{bookingId}", now);

        return
        [
            new TransactWriteItem { Put = new Put { TableName = RequireTokenLedgerTableName(), Item = DynamoTokenLedgerRepository.TokenToItem(captureEntry), ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)" } },
            new TransactWriteItem { Put = new Put { TableName = RequireEarningsLedgerTableName(), Item = DynamoTokenLedgerRepository.EarningToItem(earningEntry), ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)" } },
            new TransactWriteItem
            {
                Update = new Update
                {
                    TableName = RequireTokenLedgerTableName(),
                    Key = Key(TokensRepositoryKeys.StudentPk(studentId), TokensRepositoryKeys.SummarySk()),
                    UpdateExpression = "SET updatedAtUtc = :updatedAtUtc ADD heldTokens :negativePrice, lifetimeSpentTokens :price",
                    ConditionExpression = "heldTokens >= :price",
                    ExpressionAttributeValues = new Dictionary<string, AttributeValue>
                    {
                        [":updatedAtUtc"] = S(now.ToString("O", CultureInfo.InvariantCulture)),
                        [":negativePrice"] = N(-studentTokenPrice),
                        [":price"] = N(studentTokenPrice)
                    }
                }
            }
        ];
    }

    public IReadOnlyList<TransactWriteItem> BuildReleaseWrites(IReadOnlyDictionary<string, AttributeValue> bookingItem, string releaseLedgerEntryId, DateTimeOffset now, int? refundTokenAmount = null)
    {
        var studentId = ReadString(bookingItem, "studentUserId") ?? string.Empty;
        var tutorId = ReadString(bookingItem, "tutorUserId") ?? string.Empty;
        var bookingId = ReadString(bookingItem, "bookingId") ?? string.Empty;
        var studentTokenPrice = ReadInt(bookingItem, "studentTokenPrice");
        var refundTokens = Math.Clamp(refundTokenAmount ?? studentTokenPrice, 0, studentTokenPrice);
        var forfeitedTokens = studentTokenPrice - refundTokens;
        var releaseEntry = new TokenLedgerEntry(releaseLedgerEntryId, studentId, tutorId, bookingId, TokenEntryTypes.BookingCancelRelease,
            refundTokens, TokenLedgerStatuses.Released, $"Token release for cancelled booking {bookingId}",
            $"booking-cancel:{bookingId}", now, studentId, BuildContext(bookingItem));

        return
        [
            new TransactWriteItem { Put = new Put { TableName = RequireTokenLedgerTableName(), Item = DynamoTokenLedgerRepository.TokenToItem(releaseEntry), ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)" } },
            new TransactWriteItem
            {
                Update = new Update
                {
                    TableName = RequireTokenLedgerTableName(),
                    Key = Key(TokensRepositoryKeys.StudentPk(studentId), TokensRepositoryKeys.SummarySk()),
                    UpdateExpression = "SET updatedAtUtc = :updatedAtUtc ADD availableTokens :refundTokens, heldTokens :negativePrice, lifetimeSpentTokens :forfeitedTokens",
                    ConditionExpression = "heldTokens >= :price",
                    ExpressionAttributeValues = new Dictionary<string, AttributeValue>
                    {
                        [":updatedAtUtc"] = S(now.ToString("O", CultureInfo.InvariantCulture)),
                        [":price"] = N(studentTokenPrice),
                        [":refundTokens"] = N(refundTokens),
                        [":forfeitedTokens"] = N(forfeitedTokens),
                        [":negativePrice"] = N(-studentTokenPrice)
                    }
                }
            }
        ];
    }

    private string RequireTokenLedgerTableName() => !string.IsNullOrWhiteSpace(_tokenLedgerTableName)
        ? _tokenLedgerTableName
        : throw new InvalidOperationException("Missing required configuration: DynamoDb__TokenLedgerTableName");

    private string RequireEarningsLedgerTableName() => !string.IsNullOrWhiteSpace(_earningsLedgerTableName)
        ? _earningsLedgerTableName
        : throw new InvalidOperationException("Missing required configuration: DynamoDb__TokenLedgerTableName or DynamoDb__TutorEarningsLedgerTableName");

    private static Dictionary<string, AttributeValue> Key(string pk, string sk) => new()
    {
        ["PK"] = S(pk),
        ["SK"] = S(sk)
    };

    private static AttributeValue S(string value) => new() { S = value };
    private static AttributeValue N(int value) => new() { N = value.ToString(CultureInfo.InvariantCulture) };
    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue> item, string name) => item.TryGetValue(name, out var value) ? value.S : null;
    private static int ReadInt(IReadOnlyDictionary<string, AttributeValue> item, string name) => item.TryGetValue(name, out var value) && int.TryParse(value.N, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) ? parsed : 0;
    private static IReadOnlyDictionary<string, string> BuildContext(TutorSubjectPricing pricing) => new Dictionary<string, string>
    {
        ["pricingId"] = pricing.PricingId,
        ["subjectId"] = pricing.SubjectId,
        ["subjectName"] = pricing.SubjectName,
        ["yearLevel"] = pricing.YearLevel,
        ["sessionType"] = pricing.SessionType,
        ["durationMinutes"] = pricing.DurationMinutes.ToString(CultureInfo.InvariantCulture),
        ["studentTokenPrice"] = pricing.StudentTokenPrice.ToString(CultureInfo.InvariantCulture),
        ["tutorPayoutTokens"] = pricing.TutorPayoutTokens.ToString(CultureInfo.InvariantCulture),
        ["platformFeeTokens"] = pricing.PlatformFeeTokens.ToString(CultureInfo.InvariantCulture)
    };

    private static IReadOnlyDictionary<string, string> BuildContext(IReadOnlyDictionary<string, AttributeValue> bookingItem)
    {
        var snapshot = bookingItem.TryGetValue("pricingSnapshot", out var snapshotAttribute) ? snapshotAttribute.M : null;
        return new Dictionary<string, string>
        {
            ["pricingId"] = ReadString(bookingItem, "pricingId") ?? ReadOptionalString(snapshot, "pricingId") ?? string.Empty,
            ["subjectId"] = ReadString(bookingItem, "subjectId") ?? ReadOptionalString(snapshot, "subjectId") ?? string.Empty,
            ["subjectName"] = ReadString(bookingItem, "subjectName") ?? ReadOptionalString(snapshot, "subjectName") ?? string.Empty,
            ["yearLevel"] = ReadString(bookingItem, "level") ?? ReadOptionalString(snapshot, "yearLevel") ?? string.Empty,
            ["sessionType"] = ReadString(bookingItem, "sessionType") ?? ReadOptionalString(snapshot, "sessionType") ?? string.Empty,
            ["durationMinutes"] = ReadInt(bookingItem, "durationMinutes").ToString(CultureInfo.InvariantCulture),
            ["studentTokenPrice"] = ReadInt(bookingItem, "studentTokenPrice").ToString(CultureInfo.InvariantCulture),
            ["tutorPayoutTokens"] = ReadInt(bookingItem, "tutorPayoutTokens").ToString(CultureInfo.InvariantCulture),
            ["platformFeeTokens"] = ReadInt(bookingItem, "platformFeeTokens").ToString(CultureInfo.InvariantCulture)
        };
    }

    private static string? ReadOptionalString(IReadOnlyDictionary<string, AttributeValue>? item, string name) => item is not null && item.TryGetValue(name, out var value) ? value.S : null;
}
