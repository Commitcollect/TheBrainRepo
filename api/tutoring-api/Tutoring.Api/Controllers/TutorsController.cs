using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using TutoringApi.Configuration;

namespace TutoringApi.Controllers;

[ApiController]
[Route("api/tutors")]
public sealed class TutorsController : ControllerBase
{
    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _dynamoDbOptions;
    private readonly ILogger<TutorsController> _logger;

    public TutorsController(
        IAmazonDynamoDB dynamoDb,
        IOptions<DynamoDbOptions> dynamoDbOptions,
        ILogger<TutorsController> logger)
    {
        _dynamoDb = dynamoDb;
        _dynamoDbOptions = dynamoDbOptions.Value;
        _logger = logger;
    }

    [HttpGet]
    public async Task<IActionResult> GetTutors(
        [FromQuery] string? subjectId,
        [FromQuery] string? level,
        CancellationToken cancellationToken)
    {
        var tableName = _dynamoDbOptions.TutorsTableName;
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot query tutors because DynamoDb:TutorsTableName is missing.");
            return Problem("Missing required configuration: DynamoDb:TutorsTableName");
        }

        var response = await _dynamoDb.ScanAsync(new ScanRequest
        {
            TableName = tableName,
            FilterExpression = "#entityType = :entityType",
            ExpressionAttributeNames = new Dictionary<string, string>
            {
                ["#entityType"] = "entityType"
            },
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":entityType"] = new() { S = "TutorProfile" }
            }
        }, cancellationToken);

        var normalizedSubjectId = subjectId?.Trim();
        var normalizedLevel = level?.Trim().ToUpperInvariant();

        var tutors = response.Items
            .Select(ToTutorResponse)
            .Where(tutor => tutor is not null)
            .Cast<TutorResponse>()
            .Where(tutor => MatchesSubject(tutor, normalizedSubjectId, normalizedLevel))
            .OrderBy(tutor => tutor.DisplayName ?? tutor.Email)
            .ToArray();

        return Ok(new TutorsResponse(tutors));
    }

    private static bool MatchesSubject(
        TutorResponse tutor,
        string? subjectId,
        string? level)
    {
        if (string.IsNullOrWhiteSpace(subjectId) && string.IsNullOrWhiteSpace(level))
        {
            return true;
        }

        return tutor.Subjects.Any(subject =>
            (string.IsNullOrWhiteSpace(subjectId)
                || string.Equals(subject.SubjectId, subjectId, StringComparison.OrdinalIgnoreCase))
            && (string.IsNullOrWhiteSpace(level)
                || string.Equals(subject.Level, level, StringComparison.OrdinalIgnoreCase)));
    }

    private static TutorResponse? ToTutorResponse(IReadOnlyDictionary<string, AttributeValue> item)
    {
        var userId = ReadString(item, "userId");
        if (string.IsNullOrWhiteSpace(userId))
        {
            return null;
        }

        return new TutorResponse(
            UserId: userId,
            Email: ReadString(item, "email") ?? string.Empty,
            DisplayName: ReadString(item, "displayName"),
            Subjects: ReadSubjects(item),
            Availability: ReadStringList(item, "availability"));
    }

    private static IReadOnlyList<TutorSubjectResponse> ReadSubjects(
        IReadOnlyDictionary<string, AttributeValue> item)
    {
        if (!item.TryGetValue("subjects", out var value)
            || value.L is null
            || value.L.Count == 0)
        {
            return [];
        }

        return value.L
            .Select(attribute => attribute.M)
            .Where(map => map is not null)
            .Select(map => new TutorSubjectResponse(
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
        IReadOnlyDictionary<string, AttributeValue> item,
        string name)
    {
        if (!item.TryGetValue(name, out var value)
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
        string name)
    {
        return item is not null
            && item.TryGetValue(name, out var value)
            && !string.IsNullOrWhiteSpace(value.S)
            ? value.S
            : null;
    }

    public sealed record TutorsResponse(IReadOnlyList<TutorResponse> Tutors);

    public sealed record TutorResponse(
        string UserId,
        string Email,
        string? DisplayName,
        IReadOnlyList<TutorSubjectResponse> Subjects,
        IReadOnlyList<string> Availability);

    public sealed record TutorSubjectResponse(
        string SubjectId,
        string Name,
        string Level);
}
