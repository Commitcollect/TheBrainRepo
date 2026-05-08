using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.Extensions.Options;
using TutoringApi.Configuration;
using TutoringApi.Domain;

namespace TutoringApi.Repositories;

public interface IUserProfileLookupRepository
{
    Task<UserProfile?> GetStudentAsync(string userId, CancellationToken cancellationToken);
    Task<UserProfile?> GetTutorAsync(string userId, CancellationToken cancellationToken);
}

public sealed class UserProfileLookupRepository(
    IAmazonDynamoDB dynamoDb,
    IOptions<DynamoDbOptions> options) : IUserProfileLookupRepository
{
    private readonly DynamoDbOptions _options = options.Value;

    public Task<UserProfile?> GetStudentAsync(string userId, CancellationToken cancellationToken) =>
        GetAsync(_options.StudentsTableName, userId, cancellationToken);

    public Task<UserProfile?> GetTutorAsync(string userId, CancellationToken cancellationToken) =>
        GetAsync(_options.TutorsTableName, userId, cancellationToken);

    private async Task<UserProfile?> GetAsync(string? tableName, string userId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(tableName) || string.IsNullOrWhiteSpace(userId))
        {
            return null;
        }

        var normalizedUserId = userId.StartsWith("USER#", StringComparison.OrdinalIgnoreCase)
            ? userId["USER#".Length..]
            : userId;

        var response = await dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = tableName,
            ConsistentRead = true,
            Key = new Dictionary<string, AttributeValue>
            {
                ["PK"] = new() { S = $"USER#{normalizedUserId}" },
                ["SK"] = new() { S = "PROFILE" }
            }
        }, cancellationToken);

        if (response.Item.Count == 0)
        {
            return null;
        }

        return new UserProfile(
            normalizedUserId,
            ReadString(response.Item, "email") ?? string.Empty,
            ReadString(response.Item, "displayName") ?? string.Empty);
    }

    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue> item, string name) =>
        item.TryGetValue(name, out var value) && !string.IsNullOrWhiteSpace(value.S) ? value.S : null;
}
