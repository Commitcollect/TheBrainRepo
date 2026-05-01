using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.Extensions.Options;
using TutoringApi.Configuration;
using TutoringApi.Helpers;

namespace TutoringApi.Services;

public sealed class DynamoSessionResolver : ISessionResolver
{
    private const string SessionSk = "META";

    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly AuthOptions _authOptions;
    private readonly DynamoDbOptions _dynamoDbOptions;
    private readonly ILogger<DynamoSessionResolver> _logger;

    public DynamoSessionResolver(
        IAmazonDynamoDB dynamoDb,
        IOptions<AuthOptions> authOptions,
        IOptions<DynamoDbOptions> dynamoDbOptions,
        ILogger<DynamoSessionResolver> logger)
    {
        _dynamoDb = dynamoDb;
        _authOptions = authOptions.Value;
        _dynamoDbOptions = dynamoDbOptions.Value;
        _logger = logger;
    }

    public async Task<SessionRecord?> ResolveAsync(HttpContext httpContext, CancellationToken ct = default)
    {
        var sessionId = httpContext.Request.Cookies[_authOptions.CookieName];

        if (string.IsNullOrWhiteSpace(sessionId))
        {
            return null;
        }

        var tableName = ResolveTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot resolve session because DynamoDb:TableName is missing.");
            return null;
        }

        var response = await _dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = tableName,
            ConsistentRead = true,
            Key = new Dictionary<string, AttributeValue>
            {
                ["PK"] = new() { S = BuildSessionPk(sessionId) },
                ["SK"] = new() { S = SessionSk }
            }
        }, ct);

        if (response.Item is null || response.Item.Count == 0)
        {
            return null;
        }

        var userId = ReadString(response.Item, "userId", "UserId");
        if (string.IsNullOrWhiteSpace(userId))
        {
            return null;
        }

        if (!TryReadUnixSeconds(response.Item, out var expiresAtUtc, "expiresAtUtc", "ExpiresAt", "ExpiresAtUtc"))
        {
            return null;
        }

        if (expiresAtUtc <= DateTimeUtc.NowUnixSeconds())
        {
            return null;
        }

        return new SessionRecord(
            SessionId: sessionId,
            UserId: userId,
            Email: ReadString(response.Item, "email", "Email"),
            ExpiresAtUtc: expiresAtUtc);
    }

    private string ResolveTableName()
    {
        if (!string.IsNullOrWhiteSpace(_dynamoDbOptions.StudentsTableName))
        {
            return _dynamoDbOptions.StudentsTableName;
        }

        if (!string.IsNullOrWhiteSpace(_dynamoDbOptions.TableName))
        {
            return _dynamoDbOptions.TableName;
        }

        return _dynamoDbOptions.IdentityTableName;
    }

    private static string BuildSessionPk(string sessionId)
    {
        return $"SESSION#{sessionId}";
    }

    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue> item, params string[] names)
    {
        foreach (var name in names)
        {
            if (item.TryGetValue(name, out var value) && !string.IsNullOrWhiteSpace(value.S))
            {
                return value.S;
            }
        }

        return null;
    }

    private static bool TryReadUnixSeconds(
        IReadOnlyDictionary<string, AttributeValue> item,
        out long value,
        params string[] names)
    {
        value = 0;

        foreach (var name in names)
        {
            if (!item.TryGetValue(name, out var attribute))
            {
                continue;
            }

            if (!string.IsNullOrWhiteSpace(attribute.N) && long.TryParse(attribute.N, out value))
            {
                return true;
            }

            if (!string.IsNullOrWhiteSpace(attribute.S)
                && DateTimeOffset.TryParse(attribute.S, out var parsedDate))
            {
                value = parsedDate.ToUnixTimeSeconds();
                return true;
            }
        }

        return false;
    }
}
