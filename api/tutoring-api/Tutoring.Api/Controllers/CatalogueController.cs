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
    private static readonly IReadOnlyList<ServiceResponse> DefaultServices =
    [
        new(
            Id: "one-on-one-tutoring",
            Name: "1-on-1 Tutoring",
            Eyebrow: "PERSONALISED IB SUPPORT",
            Description: "Private tutoring sessions matched to a student subject and level.",
            Category: "Tutoring",
            Flow: "SUBJECT_LEVEL_TUTOR_SLOT",
            IsBookable: true,
            DurationMinutes: 60,
            SubjectIds: []),
        new(
            Id: "group-sessions",
            Name: "Group Sessions",
            Eyebrow: "LEARN TOGETHER, GROW FASTER",
            Description: "Small-group subject sessions for students at the same level.",
            Category: "Tutoring",
            Flow: "SUBJECT_LEVEL_TUTOR_SLOT",
            IsBookable: true,
            DurationMinutes: 60,
            SubjectIds: []),
        new(
            Id: "ia-feedback",
            Name: "IA Feedback",
            Eyebrow: "MAXIMISE YOUR INTERNAL ASSESSMENT",
            Description: "Feedback sessions for Internal Assessment drafts and improvement plans.",
            Category: "Tutoring",
            Flow: "SUBJECT_LEVEL_TUTOR_SLOT",
            IsBookable: true,
            DurationMinutes: 60,
            SubjectIds: []),
        new(
            Id: "past-paper-videos",
            Name: "Past Paper Videos",
            Eyebrow: "WALK THROUGH REAL EXAM QUESTIONS",
            Description: "Walkthrough videos for IB past-paper questions.",
            Category: "Self-study",
            Flow: "RESOURCE_LIBRARY",
            IsBookable: false,
            DurationMinutes: null,
            SubjectIds: []),
        new(
            Id: "content-videos",
            Name: "Content Videos",
            Eyebrow: "MASTER EVERY TOPIC ON THE SYLLABUS",
            Description: "Concise lessons covering syllabus content.",
            Category: "Self-study",
            Flow: "RESOURCE_LIBRARY",
            IsBookable: false,
            DurationMinutes: null,
            SubjectIds: []),
        new(
            Id: "notes-revision-sheets",
            Name: "Notes & Revision Sheets",
            Eyebrow: "EVERYTHING YOU NEED ON ONE PAGE",
            Description: "Exam-focused notes and revision sheets.",
            Category: "Self-study",
            Flow: "RESOURCE_LIBRARY",
            IsBookable: false,
            DurationMinutes: null,
            SubjectIds: [])
    ];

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

    [HttpGet("services")]
    public async Task<IActionResult> GetServices(CancellationToken cancellationToken)
    {
        var tableName = _dynamoDbOptions.CatalogueTableName;
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogWarning("DynamoDb:CatalogueTableName is missing. Returning default services.");
            return Ok(DefaultServices);
        }

        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = tableName,
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :sk)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = new() { S = "SERVICES" },
                [":sk"] = new() { S = "SERVICE#" }
            }
        }, cancellationToken);

        var services = response.Items
            .Select(ToServiceResponse)
            .Where(service => service is not null)
            .Cast<ServiceResponse>()
            .OrderBy(service => service.Category)
            .ThenBy(service => service.Name)
            .ToArray();

        return Ok(services.Length > 0 ? services : DefaultServices);
    }

    [HttpGet("services/{serviceId}")]
    public async Task<IActionResult> GetService(
        [FromRoute] string serviceId,
        CancellationToken cancellationToken)
    {
        var servicesResult = await GetServices(cancellationToken);
        if (servicesResult is not OkObjectResult { Value: IReadOnlyList<ServiceResponse> services })
        {
            return servicesResult;
        }

        var service = services.FirstOrDefault(value =>
            string.Equals(value.Id, serviceId, StringComparison.OrdinalIgnoreCase));

        return service is null ? NotFound() : Ok(service);
    }

    [HttpGet("services/{serviceId}/subjects")]
    public async Task<IActionResult> GetServiceSubjects(
        [FromRoute] string serviceId,
        CancellationToken cancellationToken)
    {
        var servicesResult = await GetServices(cancellationToken);
        if (servicesResult is not OkObjectResult { Value: IReadOnlyList<ServiceResponse> services })
        {
            return servicesResult;
        }

        var service = services.FirstOrDefault(value =>
            string.Equals(value.Id, serviceId, StringComparison.OrdinalIgnoreCase));
        if (service is null)
        {
            return NotFound();
        }

        var subjects = await LoadSubjectsAsync(cancellationToken);
        if (service.SubjectIds.Count == 0)
        {
            return Ok(subjects);
        }

        var subjectIds = service.SubjectIds.ToHashSet(StringComparer.OrdinalIgnoreCase);
        return Ok(subjects.Where(subject => subjectIds.Contains(subject.Id)).ToArray());
    }

    [HttpGet("subjects")]
    public async Task<IActionResult> GetSubjects(CancellationToken cancellationToken)
    {
        return Ok(await LoadSubjectsAsync(cancellationToken));
    }

    private async Task<IReadOnlyList<SubjectResponse>> LoadSubjectsAsync(CancellationToken cancellationToken)
    {
        var tableName = _dynamoDbOptions.CatalogueTableName;
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogWarning("DynamoDb:CatalogueTableName is missing. Returning default subjects.");
            return DefaultSubjects;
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

        return subjects.Length > 0 ? subjects : DefaultSubjects;
    }

    private static ServiceResponse? ToServiceResponse(IReadOnlyDictionary<string, AttributeValue> item)
    {
        var serviceId = ReadString(item, "serviceId");
        var name = ReadString(item, "name");

        if (string.IsNullOrWhiteSpace(serviceId) || string.IsNullOrWhiteSpace(name))
        {
            return null;
        }

        return new ServiceResponse(
            Id: serviceId,
            Name: name,
            Eyebrow: ReadString(item, "eyebrow") ?? string.Empty,
            Description: ReadString(item, "description") ?? string.Empty,
            Category: ReadString(item, "category") ?? "Tutoring",
            Flow: ReadString(item, "flow") ?? "SUBJECT_LEVEL_TUTOR_SLOT",
            IsBookable: ReadBool(item, "isBookable") ?? true,
            DurationMinutes: ReadInt(item, "durationMinutes"),
            SubjectIds: ReadStringList(item, "subjectIds"));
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

    private static bool? ReadBool(IReadOnlyDictionary<string, AttributeValue> item, string name)
    {
        return item.TryGetValue(name, out var value) ? value.BOOL : null;
    }

    private static int? ReadInt(IReadOnlyDictionary<string, AttributeValue> item, string name)
    {
        return item.TryGetValue(name, out var value) && int.TryParse(value.N, out var result)
            ? result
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

    public sealed record ServiceResponse(
        string Id,
        string Name,
        string Eyebrow,
        string Description,
        string Category,
        string Flow,
        bool IsBookable,
        int? DurationMinutes,
        IReadOnlyList<string> SubjectIds);
}
