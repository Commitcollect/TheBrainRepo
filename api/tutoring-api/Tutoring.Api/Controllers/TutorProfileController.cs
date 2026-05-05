using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.Globalization;
using System.Text.Json.Serialization;
using TutoringApi.Configuration;
using TutoringApi.Domain;
using TutoringApi.Helpers;
using TutoringApi.Repositories;
using TutoringApi.Services;

namespace TutoringApi.Controllers;

[ApiController]
[Route("api/tutor/profile")]
public sealed class TutorProfileController : ControllerBase
{
    private const string ProfileSk = "PROFILE";
    private const string AvailabilitySk = "AVAILABILITY";
    private const string DefaultTimezone = "Australia/Sydney";

    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _dynamoDbOptions;
    private readonly ISessionResolver _sessionResolver;
    private readonly ITutorPricingRepository _tutorPricingRepository;
    private readonly ILogger<TutorProfileController> _logger;

    public TutorProfileController(
        IAmazonDynamoDB dynamoDb,
        IOptions<DynamoDbOptions> dynamoDbOptions,
        ISessionResolver sessionResolver,
        ITutorPricingRepository tutorPricingRepository,
        ILogger<TutorProfileController> logger)
    {
        _dynamoDb = dynamoDb;
        _dynamoDbOptions = dynamoDbOptions.Value;
        _sessionResolver = sessionResolver;
        _tutorPricingRepository = tutorPricingRepository;
        _logger = logger;
    }

    [HttpGet]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetProfile(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var item = await GetProfileItemAsync(session.UserId, cancellationToken);
        return Ok(ToResponse(session.UserId, session.Email, item));
    }

    [HttpPut]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UpdateProfile(
        [FromBody] UpdateTutorProfileRequest request,
        CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var displayName = request.DisplayName?.Trim();
        var availability = NormalizeAvailability(request.Availability);
        var subjects = NormalizeSubjects(request.Subjects);

        if (string.IsNullOrWhiteSpace(displayName))
        {
            return BadRequest("Name is required.");
        }

        if (availability.Count == 0)
        {
            return BadRequest("Add at least one availability option.");
        }

        if (subjects.Count == 0)
        {
            return BadRequest("Select at least one subject.");
        }

        var tableName = ResolveTutorsTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot update tutor profile because DynamoDb:TutorsTableName is missing.");
            return Problem("Missing required configuration: DynamoDb:TutorsTableName");
        }

        var now = DateTimeUtc.NowUnixSeconds();
        var email = string.IsNullOrWhiteSpace(session.Email) ? null : session.Email.Trim().ToLowerInvariant();
        var expressionNames = new Dictionary<string, string>
        {
            ["#entityType"] = "entityType",
            ["#userId"] = "userId",
            ["#displayName"] = "displayName",
            ["#availability"] = "availability",
            ["#subjects"] = "subjects",
            ["#updatedAtUtc"] = "updatedAtUtc",
            ["#updatedAtUtcIso"] = "updatedAtUtcIso",
            ["#createdAtUtc"] = "createdAtUtc",
            ["#createdAtUtcIso"] = "createdAtUtcIso"
        };
        var expressionValues = new Dictionary<string, AttributeValue>
        {
            [":entityType"] = new() { S = "TutorProfile" },
            [":userId"] = new() { S = session.UserId },
            [":displayName"] = new() { S = displayName },
            [":availability"] = new() { L = availability.Select(value => new AttributeValue { S = value }).ToList() },
            [":subjects"] = new() { L = subjects.Select(ToSubjectAttribute).ToList() },
            [":updatedAtUtc"] = new() { N = now.ToString() },
            [":updatedAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) },
            [":createdAtUtc"] = new() { N = now.ToString() },
            [":createdAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) }
        };
        var updateParts = new List<string>
        {
            "#entityType = :entityType",
            "#userId = :userId",
            "#displayName = :displayName",
            "#availability = :availability",
            "#subjects = :subjects",
            "#updatedAtUtc = :updatedAtUtc",
            "#updatedAtUtcIso = :updatedAtUtcIso",
            "#createdAtUtc = if_not_exists(#createdAtUtc, :createdAtUtc)",
            "#createdAtUtcIso = if_not_exists(#createdAtUtcIso, :createdAtUtcIso)"
        };

        if (!string.IsNullOrWhiteSpace(email))
        {
            expressionNames["#email"] = "email";
            expressionNames["#gsi1pk"] = "GSI1PK";
            expressionNames["#gsi1sk"] = "GSI1SK";
            expressionValues[":email"] = new AttributeValue { S = email };
            expressionValues[":gsi1pk"] = new AttributeValue { S = $"EMAIL#{email}" };
            expressionValues[":gsi1sk"] = new AttributeValue { S = BuildUserPk(session.UserId) };
            updateParts.Add("#email = if_not_exists(#email, :email)");
            updateParts.Add("#gsi1pk = if_not_exists(#gsi1pk, :gsi1pk)");
            updateParts.Add("#gsi1sk = if_not_exists(#gsi1sk, :gsi1sk)");
        }

        await _dynamoDb.UpdateItemAsync(new UpdateItemRequest
        {
            TableName = tableName,
            Key = BuildProfileKey(session.UserId),
            UpdateExpression = $"SET {string.Join(", ", updateParts)}",
            ExpressionAttributeNames = expressionNames,
            ExpressionAttributeValues = expressionValues
        }, cancellationToken);

        await UpsertSchedulingAvailabilityAsync(
            session.UserId,
            availability,
            now,
            cancellationToken);

        await EnsureDefaultPricingAsync(session.UserId, subjects, cancellationToken);

        var item = await GetProfileItemAsync(session.UserId, cancellationToken);
        return Ok(ToResponse(session.UserId, session.Email, item));
    }

    private async Task EnsureDefaultPricingAsync(
        string tutorUserId,
        IReadOnlyList<TutorSubject> subjects,
        CancellationToken cancellationToken)
    {
        foreach (var subject in subjects)
        {
            var existing = await _tutorPricingRepository.GetAsync(
                tutorUserId,
                subject.SubjectId,
                subject.Level,
                "ONE_ON_ONE",
                60,
                cancellationToken);

            if (existing is not null)
            {
                continue;
            }

            var now = DateTimeOffset.UtcNow;
            await _tutorPricingRepository.UpsertAsync(new TutorSubjectPricing(
                PricingId: Guid.NewGuid().ToString("N"),
                TutorId: tutorUserId,
                SubjectId: subject.SubjectId,
                SubjectName: subject.Name,
                YearLevel: subject.Level,
                SessionType: "ONE_ON_ONE",
                DurationMinutes: 60,
                StudentTokenPrice: 50,
                TutorPayoutTokens: 40,
                PlatformFeeTokens: 10,
                IsActive: true,
                CreatedAtUtc: now,
                UpdatedAtUtc: now), cancellationToken);
        }
    }

    private async Task UpsertSchedulingAvailabilityAsync(
        string tutorUserId,
        IReadOnlyList<string> availability,
        long updatedAtUtc,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot update tutor scheduling availability because DynamoDb:SchedulingTableName is missing.");
            throw new InvalidOperationException("Missing required configuration: DynamoDb:SchedulingTableName");
        }

        var blocks = BuildSchedulingBlocks(availability);
        if (blocks.Count == 0)
        {
            return;
        }

        await _dynamoDb.PutItemAsync(new PutItemRequest
        {
            TableName = tableName,
            Item = new Dictionary<string, AttributeValue>
            {
                ["PK"] = new() { S = BuildTutorSchedulingPk(tutorUserId) },
                ["SK"] = new() { S = AvailabilitySk },
                ["entityType"] = new() { S = "TutorAvailability" },
                ["tutorUserId"] = new() { S = tutorUserId },
                ["source"] = new() { S = "TutorProfileAvailability" },
                ["blocks"] = new() { L = blocks.Select(ToAvailabilityBlockAttribute).ToList() },
                ["updatedAtUtc"] = new() { N = updatedAtUtc.ToString(CultureInfo.InvariantCulture) },
                ["updatedAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(updatedAtUtc) }
            }
        }, cancellationToken);
    }

    private async Task<Dictionary<string, AttributeValue>?> GetProfileItemAsync(
        string userId,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveTutorsTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot load tutor profile because DynamoDb:TutorsTableName is missing.");
            return null;
        }

        var response = await _dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = tableName,
            ConsistentRead = true,
            Key = BuildProfileKey(userId)
        }, cancellationToken);

        return response.Item is { Count: > 0 } ? response.Item : null;
    }

    private string ResolveTutorsTableName()
    {
        return _dynamoDbOptions.TutorsTableName ?? string.Empty;
    }

    private string ResolveSchedulingTableName()
    {
        return _dynamoDbOptions.SchedulingTableName ?? string.Empty;
    }

    private static Dictionary<string, AttributeValue> BuildProfileKey(string userId)
    {
        return new Dictionary<string, AttributeValue>
        {
            ["PK"] = new() { S = BuildUserPk(userId) },
            ["SK"] = new() { S = ProfileSk }
        };
    }

    private static TutorProfileResponse ToResponse(
        string userId,
        string? sessionEmail,
        IReadOnlyDictionary<string, AttributeValue>? item)
    {
        var email = ReadString(item, "email", "Email") ?? sessionEmail ?? string.Empty;
        var displayName = ReadString(item, "displayName", "DisplayName");
        var availability = ReadStringList(item, "availability");
        var subjects = ReadSubjects(item);

        return new TutorProfileResponse(
            UserId: userId,
            Email: email,
            DisplayName: displayName,
            Availability: availability,
            Subjects: subjects,
            IsComplete: !string.IsNullOrWhiteSpace(displayName) && availability.Count > 0 && subjects.Count > 0);
    }

    private static List<string> NormalizeAvailability(IReadOnlyList<string>? availability)
    {
        if (availability is null)
        {
            return [];
        }

        return availability
            .Select(value => value.Trim())
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    private static IReadOnlyList<AvailabilityBlock> BuildSchedulingBlocks(IReadOnlyList<string> availability)
    {
        var options = availability.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var blocks = new List<AvailabilityBlock>();

        if (options.Contains("Weekday mornings"))
        {
            blocks.AddRange(BuildWeekdayBlocks("08:00", "12:00"));
        }

        if (options.Contains("Weekday afternoons"))
        {
            blocks.AddRange(BuildWeekdayBlocks("12:00", "17:00"));
        }

        if (options.Contains("Weekday evenings"))
        {
            blocks.AddRange(BuildWeekdayBlocks("17:00", "21:00"));
        }

        if (options.Contains("Saturday"))
        {
            blocks.Add(new AvailabilityBlock("SATURDAY", "10:00", "16:00", DefaultTimezone));
        }

        if (options.Contains("Sunday"))
        {
            blocks.Add(new AvailabilityBlock("SUNDAY", "10:00", "16:00", DefaultTimezone));
        }

        if (options.Contains("School holidays"))
        {
            blocks.AddRange(BuildWeekdayBlocks("10:00", "16:00"));
        }

        return blocks
            .DistinctBy(block => $"{block.DayOfWeek}:{block.StartTime}:{block.EndTime}:{block.Timezone}")
            .ToArray();
    }

    private static IReadOnlyList<AvailabilityBlock> BuildWeekdayBlocks(string startTime, string endTime)
    {
        return
        [
            new("MONDAY", startTime, endTime, DefaultTimezone),
            new("TUESDAY", startTime, endTime, DefaultTimezone),
            new("WEDNESDAY", startTime, endTime, DefaultTimezone),
            new("THURSDAY", startTime, endTime, DefaultTimezone),
            new("FRIDAY", startTime, endTime, DefaultTimezone)
        ];
    }

    private static AttributeValue ToAvailabilityBlockAttribute(AvailabilityBlock block)
    {
        return new AttributeValue
        {
            M = new Dictionary<string, AttributeValue>
            {
                ["dayOfWeek"] = new() { S = block.DayOfWeek },
                ["startTime"] = new() { S = block.StartTime },
                ["endTime"] = new() { S = block.EndTime },
                ["timezone"] = new() { S = block.Timezone }
            }
        };
    }

    private static List<TutorSubject> NormalizeSubjects(IReadOnlyList<TutorSubjectRequest>? subjects)
    {
        if (subjects is null)
        {
            return [];
        }

        return subjects
            .Select(subject => new TutorSubject(
                SubjectId: subject.SubjectId?.Trim() ?? string.Empty,
                Name: subject.Name?.Trim() ?? string.Empty,
                Level: subject.Level?.Trim().ToUpperInvariant() ?? string.Empty))
            .Where(subject =>
                !string.IsNullOrWhiteSpace(subject.SubjectId)
                && !string.IsNullOrWhiteSpace(subject.Name)
                && !string.IsNullOrWhiteSpace(subject.Level))
            .GroupBy(subject => $"{subject.SubjectId}:{subject.Level}", StringComparer.OrdinalIgnoreCase)
            .Select(group => group.First())
            .ToList();
    }

    private static AttributeValue ToSubjectAttribute(TutorSubject subject)
    {
        return new AttributeValue
        {
            M = new Dictionary<string, AttributeValue>
            {
                ["subjectId"] = new() { S = subject.SubjectId },
                ["name"] = new() { S = subject.Name },
                ["level"] = new() { S = subject.Level }
            }
        };
    }

    private static IReadOnlyList<TutorSubject> ReadSubjects(
        IReadOnlyDictionary<string, AttributeValue>? item)
    {
        if (item is null
            || !item.TryGetValue("subjects", out var value)
            || value.L is null
            || value.L.Count == 0)
        {
            return [];
        }

        return value.L
            .Select(attribute => attribute.M)
            .Where(map => map is not null)
            .Select(map => new TutorSubject(
                SubjectId: ReadString(map, "subjectId") ?? string.Empty,
                Name: ReadString(map, "name") ?? string.Empty,
                Level: ReadString(map, "level") ?? string.Empty))
            .Where(subject =>
                !string.IsNullOrWhiteSpace(subject.SubjectId)
                && !string.IsNullOrWhiteSpace(subject.Name)
                && !string.IsNullOrWhiteSpace(subject.Level))
            .ToArray();
    }

    private static IReadOnlyList<string> ReadStringList(
        IReadOnlyDictionary<string, AttributeValue>? item,
        string name)
    {
        if (item is null
            || !item.TryGetValue(name, out var value)
            || value.L is null
            || value.L.Count == 0)
        {
            return [];
        }

        return value.L
            .Select(attribute => attribute.S)
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Distinct()
            .ToArray();
    }

    private static string? ReadString(
        IReadOnlyDictionary<string, AttributeValue>? item,
        params string[] names)
    {
        if (item is null)
        {
            return null;
        }

        foreach (var name in names)
        {
            if (item.TryGetValue(name, out var value) && !string.IsNullOrWhiteSpace(value.S))
            {
                return value.S;
            }
        }

        return null;
    }

    private static string BuildUserPk(string userId)
    {
        return $"USER#{userId}";
    }

    private static string BuildTutorSchedulingPk(string userId)
    {
        return $"TUTOR#{userId}";
    }

    public sealed class UpdateTutorProfileRequest
    {
        [JsonPropertyName("displayName")]
        public string? DisplayName { get; init; }

        [JsonPropertyName("availability")]
        public IReadOnlyList<string>? Availability { get; init; }

        [JsonPropertyName("subjects")]
        public IReadOnlyList<TutorSubjectRequest>? Subjects { get; init; }
    }

    public sealed class TutorSubjectRequest
    {
        [JsonPropertyName("subjectId")]
        public string? SubjectId { get; init; }

        [JsonPropertyName("name")]
        public string? Name { get; init; }

        [JsonPropertyName("level")]
        public string? Level { get; init; }
    }

    public sealed record TutorSubject(string SubjectId, string Name, string Level);

    private sealed record AvailabilityBlock(
        string DayOfWeek,
        string StartTime,
        string EndTime,
        string Timezone);

    public sealed record TutorProfileResponse(
        string UserId,
        string Email,
        string? DisplayName,
        IReadOnlyList<string> Availability,
        IReadOnlyList<TutorSubject> Subjects,
        bool IsComplete);
}
