using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.Extensions.Options;
using System.Globalization;
using TutoringApi.Configuration;
using TutoringApi.Domain;

namespace TutoringApi.Repositories;

public sealed class DynamoTokenLedgerRepository : ITokenLedgerRepository
{
    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _options;

    public DynamoTokenLedgerRepository(IAmazonDynamoDB dynamoDb, IOptions<DynamoDbOptions> options)
    {
        _dynamoDb = dynamoDb;
        _options = options.Value;
    }

    public async Task<StudentTokenSummary> GetStudentSummaryAsync(string studentId, CancellationToken cancellationToken)
    {
        var response = await _dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = RequireTokenLedgerTableName(),
            ConsistentRead = true,
            Key = Key(TokensRepositoryKeys.StudentPk(studentId), TokensRepositoryKeys.SummarySk())
        }, cancellationToken);

        return response.Item is { Count: > 0 }
            ? SummaryFromItem(response.Item)
            : new StudentTokenSummary(studentId, 0, 0, 0, 0);
    }

    public async Task<IReadOnlyList<TokenLedgerEntry>> GetStudentLedgerAsync(string studentId, int limit, CancellationToken cancellationToken)
    {
        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = RequireTokenLedgerTableName(),
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :sk)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = S(TokensRepositoryKeys.StudentPk(studentId)),
                [":sk"] = S("TOKEN_LEDGER#")
            },
            ScanIndexForward = false,
            Limit = limit
        }, cancellationToken);

        return response.Items.Select(TokenFromItem).ToArray();
    }

    public async Task<(TokenLedgerEntry Entry, StudentTokenSummary Summary)> AdminCreditAsync(string studentId, int tokenAmount, string description, string createdByUserId, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var entry = new TokenLedgerEntry(Guid.NewGuid().ToString("N"), studentId, null, null, TokenEntryTypes.AdminCredit, tokenAmount,
            TokenLedgerStatuses.Posted, description, $"admin-credit:{studentId}:{Guid.NewGuid():N}", now, createdByUserId);

        await _dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest
        {
            TransactItems =
            [
                new TransactWriteItem
                {
                    Put = new Put
                    {
                        TableName = RequireTokenLedgerTableName(),
                        Item = TokenToItem(entry),
                        ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)"
                    }
                },
                new TransactWriteItem
                {
                    Update = new Update
                    {
                        TableName = RequireTokenLedgerTableName(),
                        Key = Key(TokensRepositoryKeys.StudentPk(studentId), TokensRepositoryKeys.SummarySk()),
                        UpdateExpression = "SET entityType = :entityType, studentId = :studentId, updatedAtUtc = :updatedAtUtc ADD availableTokens :amount, lifetimePurchasedTokens :amount, heldTokens :zero, lifetimeSpentTokens :zero",
                        ExpressionAttributeValues = new Dictionary<string, AttributeValue>
                        {
                            [":entityType"] = S("STUDENT_TOKEN_SUMMARY"),
                            [":studentId"] = S(studentId),
                            [":updatedAtUtc"] = S(now.ToString("O", CultureInfo.InvariantCulture)),
                            [":amount"] = N(tokenAmount),
                            [":zero"] = N(0)
                        }
                    }
                }
            ]
        }, cancellationToken);

        return (entry, await GetStudentSummaryAsync(studentId, cancellationToken));
    }

    public async Task<IReadOnlyList<TutorEarningsLedgerEntry>> GetTutorEarningsLedgerAsync(string tutorId, int limit, CancellationToken cancellationToken)
    {
        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = RequireEarningsTableName(),
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :sk)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = S(TokensRepositoryKeys.TutorPk(tutorId)),
                [":sk"] = S("EARNINGS_LEDGER#")
            },
            ScanIndexForward = false,
            Limit = limit
        }, cancellationToken);

        return response.Items.Select(EarningFromItem).ToArray();
    }

    public async Task<TutorEarningsSummary> GetTutorEarningsSummaryAsync(string tutorId, CancellationToken cancellationToken)
    {
        var ledger = await GetTutorEarningsLedgerAsync(tutorId, 500, cancellationToken);
        var payable = ledger.Where(entry => entry.Status == EarningStatuses.Payable).ToArray();
        var paidTokens = ledger.Where(entry => entry.Status == EarningStatuses.Paid).Sum(entry => entry.EarnedTokens);
        return new TutorEarningsSummary(tutorId, payable.Sum(entry => entry.EarnedTokens), payable.Sum(entry => entry.EstimatedPayoutCents), payable.FirstOrDefault()?.Currency ?? "AUD", paidTokens, payable.Length);
    }

    public static Dictionary<string, AttributeValue> TokenToItem(TokenLedgerEntry entry)
    {
        var item = new Dictionary<string, AttributeValue>
        {
            ["PK"] = S(TokensRepositoryKeys.StudentPk(entry.StudentId)),
            ["SK"] = S(TokensRepositoryKeys.TokenLedgerSk(entry.CreatedAtUtc, entry.LedgerEntryId)),
            ["entityType"] = S("TOKEN_LEDGER_ENTRY"),
            ["ledgerEntryId"] = S(entry.LedgerEntryId),
            ["studentId"] = S(entry.StudentId),
            ["entryType"] = S(entry.EntryType),
            ["tokenAmount"] = N(entry.TokenAmount),
            ["status"] = S(entry.Status),
            ["description"] = S(entry.Description),
            ["createdAtUtc"] = S(entry.CreatedAtUtc.ToString("O", CultureInfo.InvariantCulture))
        };

        AddOptional(item, "tutorId", entry.TutorId);
        AddOptional(item, "bookingId", entry.BookingId);
        AddOptional(item, "idempotencyKey", entry.IdempotencyKey);
        AddOptional(item, "createdByUserId", entry.CreatedByUserId);
        if (entry.Context is { Count: > 0 })
        {
            item["context"] = new AttributeValue
            {
                M = entry.Context
                    .Where(pair => !string.IsNullOrWhiteSpace(pair.Value))
                    .ToDictionary(pair => pair.Key, pair => S(pair.Value))
            };
        }

        return item;
    }

    public static Dictionary<string, AttributeValue> EarningToItem(TutorEarningsLedgerEntry entry)
    {
        var item = new Dictionary<string, AttributeValue>
        {
            ["PK"] = S(TokensRepositoryKeys.TutorPk(entry.TutorId)),
            ["SK"] = S(TokensRepositoryKeys.EarningsLedgerSk(entry.CreatedAtUtc, entry.EarningEntryId)),
            ["entityType"] = S("TUTOR_EARNINGS_LEDGER_ENTRY"),
            ["earningEntryId"] = S(entry.EarningEntryId),
            ["tutorId"] = S(entry.TutorId),
            ["studentId"] = S(entry.StudentId),
            ["bookingId"] = S(entry.BookingId),
            ["entryType"] = S(entry.EntryType),
            ["earnedTokens"] = N(entry.EarnedTokens),
            ["payoutRateCentsPerToken"] = N(entry.PayoutRateCentsPerToken),
            ["estimatedPayoutCents"] = N(entry.EstimatedPayoutCents),
            ["currency"] = S(entry.Currency),
            ["status"] = S(entry.Status),
            ["createdAtUtc"] = S(entry.CreatedAtUtc.ToString("O", CultureInfo.InvariantCulture))
        };

        AddOptional(item, "idempotencyKey", entry.IdempotencyKey);
        return item;
    }

    private string RequireTokenLedgerTableName() => !string.IsNullOrWhiteSpace(_options.TokenLedgerTableName)
        ? _options.TokenLedgerTableName
        : throw new InvalidOperationException("Missing required configuration: DynamoDb__TokenLedgerTableName");

    private string RequireEarningsTableName() => !string.IsNullOrWhiteSpace(_options.ResolvedTutorEarningsLedgerTableName)
        ? _options.ResolvedTutorEarningsLedgerTableName
        : throw new InvalidOperationException("Missing required configuration: DynamoDb__TokenLedgerTableName or DynamoDb__TutorEarningsLedgerTableName");

    private static TokenLedgerEntry TokenFromItem(IReadOnlyDictionary<string, AttributeValue> item) => new(
        ReadString(item, "ledgerEntryId") ?? string.Empty,
        ReadString(item, "studentId") ?? string.Empty,
        ReadString(item, "tutorId"),
        ReadString(item, "bookingId"),
        ReadString(item, "entryType") ?? string.Empty,
        ReadInt(item, "tokenAmount"),
        ReadString(item, "status") ?? string.Empty,
        ReadString(item, "description") ?? string.Empty,
        ReadString(item, "idempotencyKey"),
        ReadDate(item, "createdAtUtc"),
        ReadString(item, "createdByUserId"),
        ReadStringMap(item, "context"));

    private static TutorEarningsLedgerEntry EarningFromItem(IReadOnlyDictionary<string, AttributeValue> item) => new(
        ReadString(item, "earningEntryId") ?? string.Empty,
        ReadString(item, "tutorId") ?? string.Empty,
        ReadString(item, "studentId") ?? string.Empty,
        ReadString(item, "bookingId") ?? string.Empty,
        ReadString(item, "entryType") ?? string.Empty,
        ReadInt(item, "earnedTokens"),
        ReadInt(item, "payoutRateCentsPerToken"),
        ReadInt(item, "estimatedPayoutCents"),
        ReadString(item, "currency") ?? "AUD",
        ReadString(item, "status") ?? string.Empty,
        ReadString(item, "idempotencyKey"),
        ReadDate(item, "createdAtUtc"));

    private static StudentTokenSummary SummaryFromItem(IReadOnlyDictionary<string, AttributeValue> item) => new(
        ReadString(item, "studentId") ?? string.Empty,
        ReadInt(item, "availableTokens"),
        ReadInt(item, "heldTokens"),
        ReadInt(item, "lifetimePurchasedTokens"),
        ReadInt(item, "lifetimeSpentTokens"));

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

    private static AttributeValue S(string value) => new() { S = value };
    private static AttributeValue N(int value) => new() { N = value.ToString(CultureInfo.InvariantCulture) };
    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue> item, string name) => item.TryGetValue(name, out var value) ? value.S : null;
    private static int ReadInt(IReadOnlyDictionary<string, AttributeValue> item, string name) => item.TryGetValue(name, out var value) && int.TryParse(value.N, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) ? parsed : 0;
    private static DateTimeOffset ReadDate(IReadOnlyDictionary<string, AttributeValue> item, string name) => DateTimeOffset.Parse(ReadString(item, name) ?? DateTimeOffset.UnixEpoch.ToString("O"), CultureInfo.InvariantCulture);
    private static IReadOnlyDictionary<string, string>? ReadStringMap(IReadOnlyDictionary<string, AttributeValue> item, string name)
    {
        if (!item.TryGetValue(name, out var value) || value.M is null || value.M.Count == 0)
        {
            return null;
        }

        return value.M
            .Where(pair => !string.IsNullOrWhiteSpace(pair.Value.S))
            .ToDictionary(pair => pair.Key, pair => pair.Value.S);
    }
}
