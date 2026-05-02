using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using TutoringApi.Configuration;

namespace TutoringApi.Controllers;

[ApiController]
[Route("api/catalogue")]
public sealed class CatalogueController : ControllerBase
{
    private static readonly IReadOnlyList<SubjectResponse> DefaultSubjects =
    [
        new("math-aa", "Mathematics AA", ["SL", "HL"]),
        new("math-ai", "Mathematics AI", ["SL", "HL"]),
        new("physics", "Physics", ["SL", "HL"]),
        new("chemistry", "Chemistry", ["SL", "HL"]),
        new("biology", "Biology", ["SL", "HL"]),
        new("economics", "Economics", ["SL", "HL"]),
        new("business-management", "Business Management", ["SL", "HL"]),
        new("english-literature", "English Literature", ["SL", "HL"])
    ];

    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _dynamoDbOptions;
    private readonly ILogger<CatalogueController> _logger;

    public CatalogueController(
        IAmazonDynamoDB dynamoDb,
        IOptions<DynamoDbOptions> dynamoDbOptions,
        ILogger<CatalogueController> logger)
    {
        _dynamoDb = dynamoDb;
        _dynamoDbOptions = dynamoDbOptions.Value;
        _logger = logger;
    }

    [HttpGet("subjects")]
    public async Task<IActionResult> GetSubjects(CancellationToken cancellationToken)
    {
        var tableName = _dynamoDbOptions.CatalogueTableName;
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogWarning("DynamoDb:CatalogueTableName is missing. Returning default subjects.");
            return Ok(DefaultSubjects);
        }

        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = tableName,
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :sk)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = new() { S = "SUBJECTS" },
                [":sk"] = new() { S = "SUBJECT#" }
            }
        }, cancellationToken);

        var subjects = response.Items
            .Select(ToSubjectResponse)
            .Where(subject => subject is not null)
            .Cast<SubjectResponse>()
            .OrderBy(subject => subject.Name)
            .ToArray();

        return Ok(subjects.Length > 0 ? subjects : DefaultSubjects);
    }

    private static SubjectResponse? ToSubjectResponse(IReadOnlyDictionary<string, AttributeValue> item)
    {
        var subjectId = ReadString(item, "subjectId");
        var name = ReadString(item, "name");

        if (string.IsNullOrWhiteSpace(subjectId) || string.IsNullOrWhiteSpace(name))
        {
            return null;
        }

        var levels = ReadStringList(item, "levels");

        return new SubjectResponse(
            Id: subjectId,
            Name: name,
            Levels: levels.Count > 0 ? levels : ["SL", "HL"]);
    }

    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue> item, string name)
    {
        return item.TryGetValue(name, out var value) && !string.IsNullOrWhiteSpace(value.S)
            ? value.S
            : null;
    }

    private static IReadOnlyList<string> ReadStringList(
        IReadOnlyDictionary<string, AttributeValue> item,
        string name)
    {
        if (!item.TryGetValue(name, out var value))
        {
            return [];
        }

        if (value.SS is { Count: > 0 })
        {
            return value.SS.Where(level => !string.IsNullOrWhiteSpace(level)).Distinct().ToArray();
        }

        if (value.L is { Count: > 0 })
        {
            return value.L
                .Select(attribute => attribute.S)
                .Where(level => !string.IsNullOrWhiteSpace(level))
                .Distinct()
                .ToArray();
        }

        return [];
    }

    public sealed record SubjectResponse(string Id, string Name, IReadOnlyList<string> Levels);
}
