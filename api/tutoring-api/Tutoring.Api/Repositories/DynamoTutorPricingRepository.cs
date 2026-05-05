using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.Extensions.Options;
using System.Globalization;
using TutoringApi.Configuration;
using TutoringApi.Domain;

namespace TutoringApi.Repositories;

public sealed class DynamoTutorPricingRepository : ITutorPricingRepository
{
    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _options;

    public DynamoTutorPricingRepository(IAmazonDynamoDB dynamoDb, IOptions<DynamoDbOptions> options)
    {
        _dynamoDb = dynamoDb;
        _options = options.Value;
    }

    public async Task<TutorSubjectPricing> UpsertAsync(TutorSubjectPricing pricing, CancellationToken cancellationToken)
    {
        await _dynamoDb.PutItemAsync(new PutItemRequest
        {
            TableName = RequireTableName(),
            Item = ToItem(pricing)
        }, cancellationToken);

        return pricing;
    }

    public async Task<TutorSubjectPricing?> GetAsync(string tutorId, string subjectId, string yearLevel, string sessionType, int durationMinutes, CancellationToken cancellationToken)
    {
        var response = await _dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = RequireTableName(),
            ConsistentRead = true,
            Key = Key(TokensRepositoryKeys.TutorPk(tutorId), TokensRepositoryKeys.PricingSk(subjectId, yearLevel, sessionType, durationMinutes))
        }, cancellationToken);

        return response.Item is { Count: > 0 } ? FromItem(response.Item) : null;
    }

    public async Task<IReadOnlyList<TutorSubjectPricing>> ListAsync(string tutorId, bool includeInactive, CancellationToken cancellationToken)
    {
        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = RequireTableName(),
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :sk)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = S(TokensRepositoryKeys.TutorPk(tutorId)),
                [":sk"] = S("PRICING#")
            }
        }, cancellationToken);

        return response.Items
            .Select(FromItem)
            .Where(pricing => includeInactive || pricing.IsActive)
            .OrderBy(pricing => pricing.SubjectName)
            .ThenBy(pricing => pricing.YearLevel)
            .ThenBy(pricing => pricing.DurationMinutes)
            .ToArray();
    }

    private string RequireTableName() => !string.IsNullOrWhiteSpace(_options.TutorPricingTableName)
        ? _options.TutorPricingTableName
        : throw new InvalidOperationException("Missing required configuration: DynamoDb__TutorPricingTableName");

    private static Dictionary<string, AttributeValue> ToItem(TutorSubjectPricing pricing) => new()
    {
        ["PK"] = S(TokensRepositoryKeys.TutorPk(pricing.TutorId)),
        ["SK"] = S(TokensRepositoryKeys.PricingSk(pricing.SubjectId, pricing.YearLevel, pricing.SessionType, pricing.DurationMinutes)),
        ["entityType"] = S("TUTOR_SUBJECT_PRICING"),
        ["pricingId"] = S(pricing.PricingId),
        ["tutorId"] = S(pricing.TutorId),
        ["subjectId"] = S(pricing.SubjectId),
        ["subjectName"] = S(pricing.SubjectName),
        ["yearLevel"] = S(pricing.YearLevel),
        ["sessionType"] = S(pricing.SessionType),
        ["durationMinutes"] = N(pricing.DurationMinutes),
        ["studentTokenPrice"] = N(pricing.StudentTokenPrice),
        ["tutorPayoutTokens"] = N(pricing.TutorPayoutTokens),
        ["platformFeeTokens"] = N(pricing.PlatformFeeTokens),
        ["currency"] = S("TOKENS"),
        ["isActive"] = new() { BOOL = pricing.IsActive },
        ["createdAtUtc"] = S(pricing.CreatedAtUtc.ToString("O", CultureInfo.InvariantCulture)),
        ["updatedAtUtc"] = S(pricing.UpdatedAtUtc.ToString("O", CultureInfo.InvariantCulture))
    };

    private static TutorSubjectPricing FromItem(IReadOnlyDictionary<string, AttributeValue> item) => new(
        ReadString(item, "pricingId") ?? string.Empty,
        ReadString(item, "tutorId") ?? string.Empty,
        ReadString(item, "subjectId") ?? string.Empty,
        ReadString(item, "subjectName") ?? string.Empty,
        ReadString(item, "yearLevel") ?? string.Empty,
        ReadString(item, "sessionType") ?? string.Empty,
        ReadInt(item, "durationMinutes"),
        ReadInt(item, "studentTokenPrice"),
        ReadInt(item, "tutorPayoutTokens"),
        ReadInt(item, "platformFeeTokens"),
        ReadBool(item, "isActive"),
        ReadDate(item, "createdAtUtc"),
        ReadDate(item, "updatedAtUtc"));

    private static Dictionary<string, AttributeValue> Key(string pk, string sk) => new()
    {
        ["PK"] = S(pk),
        ["SK"] = S(sk)
    };

    private static AttributeValue S(string value) => new() { S = value };
    private static AttributeValue N(int value) => new() { N = value.ToString(CultureInfo.InvariantCulture) };
    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue> item, string name) => item.TryGetValue(name, out var value) ? value.S : null;
    private static int ReadInt(IReadOnlyDictionary<string, AttributeValue> item, string name) => item.TryGetValue(name, out var value) && int.TryParse(value.N, NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed) ? parsed : 0;
    private static bool ReadBool(IReadOnlyDictionary<string, AttributeValue> item, string name) => item.TryGetValue(name, out var value) && value.BOOL;
    private static DateTimeOffset ReadDate(IReadOnlyDictionary<string, AttributeValue> item, string name) => DateTimeOffset.Parse(ReadString(item, name) ?? DateTimeOffset.UnixEpoch.ToString("O"), CultureInfo.InvariantCulture);
}
