using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.Text.Json.Serialization;
using TutoringApi.Configuration;
using TutoringApi.Helpers;
using TutoringApi.Services;

namespace TutoringApi.Controllers;

[ApiController]
[Route("api/student/profile")]
public sealed class StudentProfileController : ControllerBase
{
    private const string ProfileSk = "PROFILE";

    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _dynamoDbOptions;
    private readonly ISessionResolver _sessionResolver;
    private readonly ILogger<StudentProfileController> _logger;

    public StudentProfileController(
        IAmazonDynamoDB dynamoDb,
        IOptions<DynamoDbOptions> dynamoDbOptions,
        ISessionResolver sessionResolver,
        ILogger<StudentProfileController> logger)
    {
        _dynamoDb = dynamoDb;
        _dynamoDbOptions = dynamoDbOptions.Value;
        _sessionResolver = sessionResolver;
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
        if (item is null)
        {
            return Ok(ToResponse(session.UserId, session.Email, null));
        }

        return Ok(ToResponse(session.UserId, session.Email, item));
    }

    [HttpPut]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UpdateProfile(
        [FromBody] UpdateStudentProfileRequest request,
        CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var displayName = request.DisplayName?.Trim();
        var school = request.School?.Trim();
        var yearLevel = request.YearLevel?.Trim();
        var subjects = NormalizeSubjects(request.Subjects);

        if (string.IsNullOrWhiteSpace(displayName))
        {
            return BadRequest("Name is required.");
        }

        if (string.IsNullOrWhiteSpace(school))
        {
            return BadRequest("School is required.");
        }

        if (string.IsNullOrWhiteSpace(yearLevel))
        {
            return BadRequest("Year level is required.");
        }

        if (subjects.Count == 0)
        {
            return BadRequest("Select at least one subject.");
        }

        var tableName = ResolveStudentsTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot update student profile because DynamoDb:StudentsTableName is missing.");
            return Problem("Missing required configuration: DynamoDb:StudentsTableName");
        }

        var now = DateTimeUtc.NowUnixSeconds();
        var email = string.IsNullOrWhiteSpace(session.Email) ? null : session.Email.Trim().ToLowerInvariant();
        var expressionNames = new Dictionary<string, string>
        {
            ["#entityType"] = "entityType",
            ["#userId"] = "userId",
            ["#displayName"] = "displayName",
            ["#school"] = "school",
            ["#yearLevel"] = "yearLevel",
            ["#subjects"] = "subjects",
            ["#updatedAtUtc"] = "updatedAtUtc",
            ["#updatedAtUtcIso"] = "updatedAtUtcIso",
            ["#createdAtUtc"] = "createdAtUtc",
            ["#createdAtUtcIso"] = "createdAtUtcIso"
        };
        var expressionValues = new Dictionary<string, AttributeValue>
        {
            [":entityType"] = new() { S = "StudentProfile" },
            [":userId"] = new() { S = session.UserId },
            [":displayName"] = new() { S = displayName },
            [":school"] = new() { S = school },
            [":yearLevel"] = new() { S = yearLevel },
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
            "#school = :school",
            "#yearLevel = :yearLevel",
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

        var item = await GetProfileItemAsync(session.UserId, cancellationToken);
        return Ok(ToResponse(session.UserId, session.Email, item));
    }

    private async Task<Dictionary<string, AttributeValue>?> GetProfileItemAsync(
        string userId,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveStudentsTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot load student profile because DynamoDb:StudentsTableName is missing.");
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

    private string ResolveStudentsTableName()
    {
        return _dynamoDbOptions.StudentsTableName ?? string.Empty;
    }

    private static Dictionary<string, AttributeValue> BuildProfileKey(string userId)
    {
        return new Dictionary<string, AttributeValue>
        {
            ["PK"] = new() { S = BuildUserPk(userId) },
            ["SK"] = new() { S = ProfileSk }
        };
    }

    private static StudentProfileResponse ToResponse(
        string userId,
        string? sessionEmail,
        IReadOnlyDictionary<string, AttributeValue>? item)
    {
        var email = ReadString(item, "email", "Email") ?? sessionEmail ?? string.Empty;
        var displayName = ReadString(item, "displayName", "DisplayName");
        var school = ReadString(item, "school", "School");
        var yearLevel = ReadString(item, "yearLevel", "YearLevel");
        var subjects = ReadSubjects(item);

        return new StudentProfileResponse(
            UserId: userId,
            Email: email,
            DisplayName: displayName,
            School: school,
            YearLevel: yearLevel,
            Subjects: subjects,
            IsComplete: !string.IsNullOrWhiteSpace(displayName)
                && !string.IsNullOrWhiteSpace(school)
                && !string.IsNullOrWhiteSpace(yearLevel)
                && subjects.Count > 0);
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

    private static List<StudentSubject> NormalizeSubjects(IReadOnlyList<StudentSubjectRequest>? subjects)
    {
        if (subjects is null)
        {
            return [];
        }

        return subjects
            .Select(subject => new StudentSubject(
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

    private static AttributeValue ToSubjectAttribute(StudentSubject subject)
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

    private static IReadOnlyList<StudentSubject> ReadSubjects(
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
            .Select(map => new StudentSubject(
                SubjectId: ReadString(map, "subjectId") ?? string.Empty,
                Name: ReadString(map, "name") ?? string.Empty,
                Level: ReadString(map, "level") ?? string.Empty))
            .Where(subject =>
                !string.IsNullOrWhiteSpace(subject.SubjectId)
                && !string.IsNullOrWhiteSpace(subject.Name)
                && !string.IsNullOrWhiteSpace(subject.Level))
            .ToArray();
    }

    public sealed class UpdateStudentProfileRequest
    {
        [JsonPropertyName("displayName")]
        public string? DisplayName { get; init; }

        [JsonPropertyName("school")]
        public string? School { get; init; }

        [JsonPropertyName("yearLevel")]
        public string? YearLevel { get; init; }

        [JsonPropertyName("subjects")]
        public IReadOnlyList<StudentSubjectRequest>? Subjects { get; init; }
    }

    public sealed class StudentSubjectRequest
    {
        [JsonPropertyName("subjectId")]
        public string? SubjectId { get; init; }

        [JsonPropertyName("name")]
        public string? Name { get; init; }

        [JsonPropertyName("level")]
        public string? Level { get; init; }
    }

    public sealed record StudentSubject(string SubjectId, string Name, string Level);

    public sealed record StudentProfileResponse(
        string UserId,
        string Email,
        string? DisplayName,
        string? School,
        string? YearLevel,
        IReadOnlyList<StudentSubject> Subjects,
        bool IsComplete);
}
