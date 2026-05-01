using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.Extensions.Options;
using System.Globalization;
using TutoringApi.Configuration;
using TutoringApi.Models;

namespace TutoringApi.Repositories;

public sealed class IdentityRepository : IIdentityRepository
{
    private const string SessionSk = "META";

    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _options;
    private readonly ILogger<IdentityRepository> _logger;

    public IdentityRepository(
        IAmazonDynamoDB dynamoDb,
        IOptions<DynamoDbOptions> options,
        ILogger<IdentityRepository> logger)
    {
        _dynamoDb = dynamoDb;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<IdentitySessionRecord?> GetSessionAsync(
        string sessionId,
        CancellationToken cancellationToken)
    {
        var request = new GetItemRequest
        {
            TableName = _options.IdentityTableName,
            ConsistentRead = true,
            Key = new Dictionary<string, AttributeValue>
            {
                ["PK"] = new() { S = BuildSessionPk(sessionId) },
                ["SK"] = new() { S = SessionSk }
            }
        };

        var response = await _dynamoDb.GetItemAsync(request, cancellationToken);

        if (response.Item is null || response.Item.Count == 0)
        {
            return null;
        }

        if (!TryMapSession(sessionId, response.Item, out var session))
        {
            _logger.LogWarning("Session item {SessionKey} could not be mapped.", ToLogKey(sessionId));
            return null;
        }

        return session;
    }

    private static string BuildSessionPk(string sessionId)
    {
        return $"SESSION#{sessionId}";
    }

    private static bool TryMapSession(
        string sessionId,
        IReadOnlyDictionary<string, AttributeValue> item,
        out IdentitySessionRecord? session)
    {
        session = null;

        if (!TryReadDateTimeOffset(item, out var expiresAtUtc, "sessionExpiresAtUtc", "expiresAtUtc", "ExpiresAtUtc"))
        {
            return false;
        }

        var status = ReadString(item, "status", "Status");
        var isActiveFlag = ReadBool(item, "isActive", "IsActive");
        var isRevoked = ReadBool(item, "isRevoked", "IsRevoked", "revoked", "Revoked") ?? false;
        isRevoked = isRevoked || HasValue(item, "revokedAtUtc", "RevokedAtUtc");

        session = new IdentitySessionRecord(
            SessionId: sessionId,
            UserId: ReadString(item, "userId", "UserId") ?? string.Empty,
            ActorType: ReadString(item, "actorType", "ActorType") ?? string.Empty,
            ActorId: ReadString(item, "actorId", "ActorId") ?? string.Empty,
            Email: ReadString(item, "email", "Email"),
            Roles: ReadStringList(item, "roles", "Roles"),
            ExpiresAtUtc: expiresAtUtc,
            IsActive: IsStatusActive(status) || isActiveFlag == true,
            IsRevoked: isRevoked);

        return true;
    }

    private static bool IsStatusActive(string? status)
    {
        return string.Equals(status, "ACTIVE", StringComparison.OrdinalIgnoreCase)
            || string.Equals(status, "Active", StringComparison.OrdinalIgnoreCase);
    }

    private static bool HasValue(IReadOnlyDictionary<string, AttributeValue> item, params string[] names)
    {
        return names.Any(name => item.TryGetValue(name, out var value) && !IsEmpty(value));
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

    private static bool? ReadBool(IReadOnlyDictionary<string, AttributeValue> item, params string[] names)
    {
        foreach (var name in names)
        {
            if (!item.TryGetValue(name, out var value))
            {
                continue;
            }

            if (value.IsBOOLSet)
            {
                return value.BOOL;
            }

            if (!string.IsNullOrWhiteSpace(value.S) && bool.TryParse(value.S, out var parsedString))
            {
                return parsedString;
            }

            if (!string.IsNullOrWhiteSpace(value.N) && value.N is "0" or "1")
            {
                return value.N == "1";
            }
        }

        return null;
    }

    private static IReadOnlyList<string> ReadStringList(
        IReadOnlyDictionary<string, AttributeValue> item,
        params string[] names)
    {
        foreach (var name in names)
        {
            if (!item.TryGetValue(name, out var value))
            {
                continue;
            }

            if (value.SS is { Count: > 0 })
            {
                return value.SS.Where(role => !string.IsNullOrWhiteSpace(role)).Distinct().ToArray();
            }

            if (value.L is { Count: > 0 })
            {
                return value.L
                    .Select(attribute => attribute.S)
                    .Where(role => !string.IsNullOrWhiteSpace(role))
                    .Distinct()
                    .ToArray();
            }

            if (!string.IsNullOrWhiteSpace(value.S))
            {
                return value.S
                    .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
                    .Distinct()
                    .ToArray();
            }
        }

        return Array.Empty<string>();
    }

    private static bool TryReadDateTimeOffset(
        IReadOnlyDictionary<string, AttributeValue> item,
        out DateTimeOffset value,
        params string[] names)
    {
        value = default;

        foreach (var name in names)
        {
            if (!item.TryGetValue(name, out var attribute))
            {
                continue;
            }

            if (!string.IsNullOrWhiteSpace(attribute.S)
                && DateTimeOffset.TryParse(
                    attribute.S,
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
                    out var parsedString))
            {
                value = parsedString.ToUniversalTime();
                return true;
            }

            if (!string.IsNullOrWhiteSpace(attribute.N)
                && long.TryParse(attribute.N, out var parsedNumber))
            {
                value = parsedNumber > 10_000_000_000
                    ? DateTimeOffset.FromUnixTimeMilliseconds(parsedNumber)
                    : DateTimeOffset.FromUnixTimeSeconds(parsedNumber);
                return true;
            }
        }

        return false;
    }

    private static bool IsEmpty(AttributeValue value)
    {
        return string.IsNullOrWhiteSpace(value.S)
            && string.IsNullOrWhiteSpace(value.N)
            && (value.SS is null || value.SS.Count == 0)
            && (value.L is null || value.L.Count == 0)
            && !value.IsBOOLSet;
    }

    private static string ToLogKey(string sessionId)
    {
        if (sessionId.Length <= 8)
        {
            return "***";
        }

        return $"***{sessionId[^8..]}";
    }
}
