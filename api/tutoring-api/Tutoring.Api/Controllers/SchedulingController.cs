using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.Globalization;
using System.Text.Json.Serialization;
using TutoringApi.Configuration;
using TutoringApi.Contracts.Tokens;
using TutoringApi.Helpers;
using TutoringApi.Services;
using TutoringApi.Services.Tokens;

namespace TutoringApi.Controllers;

[ApiController]
public sealed class SchedulingController : ControllerBase
{
    private const string AvailabilitySk = "AVAILABILITY";
    private const int DefaultSlotMinutes = 60;
    private const int MaxWindowDays = 45;

    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly DynamoDbOptions _dynamoDbOptions;
    private readonly ISessionResolver _sessionResolver;
    private readonly IBookingTokenService _bookingTokenService;
    private readonly ILogger<SchedulingController> _logger;

    public SchedulingController(
        IAmazonDynamoDB dynamoDb,
        IOptions<DynamoDbOptions> dynamoDbOptions,
        ISessionResolver sessionResolver,
        IBookingTokenService bookingTokenService,
        ILogger<SchedulingController> logger)
    {
        _dynamoDb = dynamoDb;
        _dynamoDbOptions = dynamoDbOptions.Value;
        _sessionResolver = sessionResolver;
        _bookingTokenService = bookingTokenService;
        _logger = logger;
    }

    [HttpPut("api/tutor/availability")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UpdateTutorAvailability(
        [FromBody] UpdateTutorAvailabilityRequest request,
        CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var blocks = NormalizeAvailabilityBlocks(request.Blocks);
        if (blocks.Count == 0)
        {
            return BadRequest("Add at least one valid availability block.");
        }

        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot update tutor availability because DynamoDb:SchedulingTableName is missing.");
            return Problem("Missing required configuration: DynamoDb:SchedulingTableName");
        }

        var now = DateTimeUtc.NowUnixSeconds();
        await _dynamoDb.PutItemAsync(new PutItemRequest
        {
            TableName = tableName,
            Item = new Dictionary<string, AttributeValue>
            {
                ["PK"] = new() { S = BuildTutorPk(session.UserId) },
                ["SK"] = new() { S = AvailabilitySk },
                ["entityType"] = new() { S = "TutorAvailability" },
                ["tutorUserId"] = new() { S = session.UserId },
                ["blocks"] = new() { L = blocks.Select(ToAvailabilityBlockAttribute).ToList() },
                ["updatedAtUtc"] = new() { N = now.ToString(CultureInfo.InvariantCulture) },
                ["updatedAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) }
            }
        }, cancellationToken);

        return Ok(new TutorAvailabilityResponse(session.UserId, blocks));
    }

    [HttpGet("api/tutors/{tutorUserId}/availability")]
    public async Task<IActionResult> GetTutorAvailability(
        [FromRoute] string tutorUserId,
        CancellationToken cancellationToken)
    {
        var item = await GetAvailabilityItemAsync(tutorUserId, cancellationToken);
        return Ok(new TutorAvailabilityResponse(tutorUserId, ReadAvailabilityBlocks(item)));
    }

    [HttpGet("api/scheduling/slots")]
    public async Task<IActionResult> GetSlots(
        [FromQuery] string tutorUserId,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromQuery] int? durationMinutes,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(tutorUserId))
        {
            return BadRequest("tutorUserId is required.");
        }

        var fromUtc = (from ?? DateTimeOffset.UtcNow).ToUniversalTime();
        var toUtc = (to ?? fromUtc.AddDays(14)).ToUniversalTime();
        if (toUtc <= fromUtc)
        {
            return BadRequest("to must be after from.");
        }

        if ((toUtc - fromUtc).TotalDays > MaxWindowDays)
        {
            return BadRequest($"Slot lookup is limited to {MaxWindowDays} days.");
        }

        var minutes = durationMinutes.GetValueOrDefault(DefaultSlotMinutes);
        if (minutes is < 15 or > 180)
        {
            return BadRequest("durationMinutes must be between 15 and 180.");
        }

        var availabilityItem = await GetAvailabilityItemAsync(tutorUserId, cancellationToken);
        var blocks = ReadAvailabilityBlocks(availabilityItem);
        if (blocks.Count == 0)
        {
            return Ok(new SlotsResponse(tutorUserId, fromUtc, toUtc, minutes, []));
        }

        var bookedSlotStarts = await GetBookedSlotStartsAsync(tutorUserId, cancellationToken);
        var slots = BuildSlots(tutorUserId, blocks, bookedSlotStarts, fromUtc, toUtc, minutes);
        return Ok(new SlotsResponse(tutorUserId, fromUtc, toUtc, minutes, slots));
    }

    [HttpPost("api/bookings")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> CreateBooking(
        [FromBody] CreateBookingRequest request,
        CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        if (string.IsNullOrWhiteSpace(request.TutorUserId))
        {
            return BadRequest("tutorUserId is required.");
        }

        if (string.IsNullOrWhiteSpace(request.SubjectId))
        {
            return BadRequest("subjectId is required.");
        }

        if (string.IsNullOrWhiteSpace(request.Level))
        {
            return BadRequest("level is required.");
        }

        var startAtUtc = request.StartAtUtc.ToUniversalTime();
        var duration = request.DurationMinutes.GetValueOrDefault(DefaultSlotMinutes);
        var sessionType = string.IsNullOrWhiteSpace(request.SessionType)
            ? "ONE_ON_ONE"
            : request.SessionType.Trim().ToUpperInvariant();
        if (duration is < 15 or > 180)
        {
            return BadRequest("durationMinutes must be between 15 and 180.");
        }

        if (startAtUtc <= DateTimeOffset.UtcNow.AddMinutes(-1))
        {
            return BadRequest("startAtUtc must be in the future.");
        }

        BookingResponse? booking;
        try
        {
            booking = await TryCreateBookingAsync(
                session,
                request.TutorUserId.Trim(),
                request.SubjectId.Trim(),
                request.SubjectName?.Trim(),
                request.Level.Trim().ToUpperInvariant(),
                sessionType,
                startAtUtc,
                duration,
                cancellationToken);
        }
        catch (InvalidOperationException ex)
        {
            _logger.LogWarning(ex, "Booking rejected before token hold could be created.");
            return Conflict(ex.Message);
        }

        if (booking is null)
        {
            return Conflict("That slot has already been booked.");
        }

        return Ok(booking);
    }

    [HttpGet("api/student/bookings")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetStudentBookings(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var bookings = await QueryBookingsAsync(BuildStudentPk(session.UserId), cancellationToken);
        return Ok(new BookingsResponse(bookings));
    }

    [HttpGet("api/tutor/bookings")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetTutorBookings(CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var bookings = await QueryBookingsAsync(BuildTutorPk(session.UserId), cancellationToken);
        return Ok(new BookingsResponse(bookings));
    }

    [HttpPost("api/tutor/bookings/{bookingId}/status")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UpdateTutorBookingStatus(
        [FromRoute] string bookingId,
        [FromBody] UpdateBookingStatusRequest request,
        CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var status = NormalizeBookingStatus(request.Status);
        if (status is null)
        {
            return BadRequest("Status must be CONFIRMED or DECLINED.");
        }

        if (string.IsNullOrWhiteSpace(bookingId))
        {
            return BadRequest("bookingId is required.");
        }

        var bookingItem = await FindTutorBookingAsync(session.UserId, bookingId.Trim(), cancellationToken);
        if (bookingItem is null)
        {
            return NotFound("Booking not found.");
        }

        var currentStatus = ReadString(bookingItem, "status");
        var tokenStatus = ReadString(bookingItem, "tokenStatus");
        if (!string.Equals(currentStatus, "TOKEN_HELD", StringComparison.OrdinalIgnoreCase)
            || !string.Equals(tokenStatus, "HELD", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict("Only token-held booking requests can be confirmed or declined.");
        }

        var updated = await UpdateBookingStatusAsync(bookingItem, status, cancellationToken);
        return Ok(updated);
    }

    [HttpPost("api/admin/bookings/{bookingId}/complete")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> CompleteBooking(
        [FromRoute] string bookingId,
        CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        if (!string.Equals(session.Role, "ADMIN", StringComparison.OrdinalIgnoreCase))
        {
            return Forbid();
        }

        var bookingItem = await FindBookingByIdAsync(bookingId, cancellationToken);
        if (bookingItem is null)
        {
            return NotFound("Booking not found.");
        }

        if (string.Equals(ReadString(bookingItem, "status"), "COMPLETED", StringComparison.OrdinalIgnoreCase)
            || string.Equals(ReadString(bookingItem, "tokenStatus"), "CAPTURED", StringComparison.OrdinalIgnoreCase))
        {
            return Ok(new CompleteBookingResponse(
                bookingId,
                "COMPLETED",
                ReadInt(bookingItem, "studentTokenPrice"),
                ReadInt(bookingItem, "tutorPayoutTokens"),
                ReadInt(bookingItem, "platformFeeTokens")));
        }

        if (!string.Equals(ReadString(bookingItem, "tokenStatus"), "HELD", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict("Booking cannot be completed because tokens are not held.");
        }

        var tableName = ResolveSchedulingTableName();
        var now = DateTimeUtc.NowUnixSeconds();
        var captureLedgerEntryId = Guid.NewGuid().ToString("N");
        var earningEntryId = Guid.NewGuid().ToString("N");
        var tutorPk = BuildTutorPk(ReadString(bookingItem, "tutorUserId") ?? string.Empty);
        var studentPk = BuildStudentPk(ReadString(bookingItem, "studentUserId") ?? string.Empty);
        var bookingSk = ReadString(bookingItem, "SK") ?? BuildBookingSk(ReadString(bookingItem, "startAtUtc") ?? string.Empty, bookingId);

        var transactItems = BuildBookingStateUpdateWrites(tableName, tutorPk, studentPk, bookingSk, "COMPLETED", "CAPTURED", captureLedgerEntryId, null, earningEntryId, now);
        transactItems.AddRange(_bookingTokenService.BuildCaptureWrites(bookingItem, captureLedgerEntryId, earningEntryId, DateTimeOffset.FromUnixTimeSeconds(now)));

        await _dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest { TransactItems = transactItems }, cancellationToken);

        return Ok(new CompleteBookingResponse(
            bookingId,
            "COMPLETED",
            ReadInt(bookingItem, "studentTokenPrice"),
            ReadInt(bookingItem, "tutorPayoutTokens"),
            ReadInt(bookingItem, "platformFeeTokens")));
    }

    [HttpPost("api/bookings/{bookingId}/cancel")]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> CancelBooking(
        [FromRoute] string bookingId,
        CancellationToken cancellationToken)
    {
        var session = await _sessionResolver.ResolveAsync(HttpContext, cancellationToken);
        if (session is null)
        {
            return Unauthorized();
        }

        var bookingItem = await FindStudentBookingAsync(session.UserId, bookingId, cancellationToken);
        if (bookingItem is null)
        {
            return NotFound("Booking not found.");
        }

        if (string.Equals(ReadString(bookingItem, "status"), "CANCELLED", StringComparison.OrdinalIgnoreCase))
        {
            var tokenStatus = ReadString(bookingItem, "tokenStatus") ?? string.Empty;
            var returned = string.Equals(tokenStatus, "RELEASED", StringComparison.OrdinalIgnoreCase) ? ReadInt(bookingItem, "studentTokenPrice") : 0;
            return Ok(new CancelBookingTokenResponse(bookingId, "CANCELLED", tokenStatus, returned, 0));
        }

        if (string.Equals(ReadString(bookingItem, "status"), "COMPLETED", StringComparison.OrdinalIgnoreCase)
            || string.Equals(ReadString(bookingItem, "tokenStatus"), "CAPTURED", StringComparison.OrdinalIgnoreCase))
        {
            return Conflict("Completed bookings require a manual refund/reversal workflow.");
        }

        var tableName = ResolveSchedulingTableName();
        var now = DateTimeUtc.NowUnixSeconds();
        var releaseLedgerEntryId = Guid.NewGuid().ToString("N");
        var tokenPrice = ReadInt(bookingItem, "studentTokenPrice");
        var refundTokens = CalculateCancellationRefundTokens(bookingItem, DateTimeOffset.UtcNow);
        var tutorPk = BuildTutorPk(ReadString(bookingItem, "tutorUserId") ?? string.Empty);
        var studentPk = BuildStudentPk(session.UserId);
        var bookingSk = ReadString(bookingItem, "SK") ?? BuildBookingSk(ReadString(bookingItem, "startAtUtc") ?? string.Empty, bookingId);
        var slotSk = BuildSlotSk(ReadString(bookingItem, "startAtUtc") ?? string.Empty);

        var transactItems = BuildBookingStateUpdateWrites(tableName, tutorPk, studentPk, bookingSk, "CANCELLED", "RELEASED", null, releaseLedgerEntryId, null, now);
        transactItems.Add(new TransactWriteItem { Delete = new Delete { TableName = tableName, Key = BuildKey(tutorPk, slotSk) } });
        transactItems.AddRange(_bookingTokenService.BuildReleaseWrites(bookingItem, releaseLedgerEntryId, DateTimeOffset.FromUnixTimeSeconds(now), refundTokens));

        await _dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest { TransactItems = transactItems }, cancellationToken);

        return Ok(new CancelBookingTokenResponse(bookingId, "CANCELLED", "RELEASED", refundTokens, tokenPrice - refundTokens));
    }

    private async Task<BookingResponse?> TryCreateBookingAsync(
        SessionRecord session,
        string tutorUserId,
        string subjectId,
        string? subjectName,
        string level,
        string sessionType,
        DateTimeOffset startAtUtc,
        int durationMinutes,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot create booking because DynamoDb:SchedulingTableName is missing.");
            throw new InvalidOperationException("Missing required configuration: DynamoDb:SchedulingTableName");
        }

        var bookingId = Guid.NewGuid().ToString("N");
        var endAtUtc = startAtUtc.AddMinutes(durationMinutes);
        var now = DateTimeUtc.NowUnixSeconds();
        var startIso = ToUtcIso(startAtUtc);
        var endIso = ToUtcIso(endAtUtc);
        var studentUserId = session.UserId;
        var status = "TOKEN_HELD";
        var pricing = await _bookingTokenService.RequireActivePricingAsync(tutorUserId, subjectId, level, sessionType, durationMinutes, cancellationToken);
        var holdLedgerEntryId = Guid.NewGuid().ToString("N");

        var attributes = new Dictionary<string, AttributeValue>
        {
            ["entityType"] = new() { S = "Booking" },
            ["bookingId"] = new() { S = bookingId },
            ["studentUserId"] = new() { S = studentUserId },
            ["tutorUserId"] = new() { S = tutorUserId },
            ["subjectId"] = new() { S = subjectId },
            ["level"] = new() { S = level },
            ["sessionType"] = new() { S = sessionType },
            ["startAtUtc"] = new() { S = startIso },
            ["endAtUtc"] = new() { S = endIso },
            ["durationMinutes"] = new() { N = durationMinutes.ToString(CultureInfo.InvariantCulture) },
            ["status"] = new() { S = status },
            ["createdAtUtc"] = new() { N = now.ToString(CultureInfo.InvariantCulture) },
            ["createdAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) }
        };

        foreach (var pair in _bookingTokenService.BuildPricingSnapshotAttributes(pricing, holdLedgerEntryId))
        {
            attributes[pair.Key] = pair.Value;
        }

        if (!string.IsNullOrWhiteSpace(session.Email))
        {
            attributes["studentEmail"] = new AttributeValue { S = session.Email.Trim().ToLowerInvariant() };
        }

        var studentDisplayName = await GetStudentDisplayNameAsync(studentUserId, cancellationToken);
        if (!string.IsNullOrWhiteSpace(studentDisplayName))
        {
            attributes["studentDisplayName"] = new AttributeValue { S = studentDisplayName };
        }

        if (!string.IsNullOrWhiteSpace(subjectName))
        {
            attributes["subjectName"] = new AttributeValue { S = subjectName };
        }

        var tutorBooking = CloneAttributes(attributes);
        tutorBooking["PK"] = new AttributeValue { S = BuildTutorPk(tutorUserId) };
        tutorBooking["SK"] = new AttributeValue { S = BuildBookingSk(startIso, bookingId) };

        var studentBooking = CloneAttributes(attributes);
        studentBooking["PK"] = new AttributeValue { S = BuildStudentPk(studentUserId) };
        studentBooking["SK"] = new AttributeValue { S = BuildBookingSk(startIso, bookingId) };

        var slotLock = new Dictionary<string, AttributeValue>
        {
            ["PK"] = new() { S = BuildTutorPk(tutorUserId) },
            ["SK"] = new() { S = BuildSlotSk(startIso) },
            ["entityType"] = new() { S = "SlotLock" },
            ["bookingId"] = new() { S = bookingId },
            ["studentUserId"] = new() { S = studentUserId },
            ["tutorUserId"] = new() { S = tutorUserId },
            ["startAtUtc"] = new() { S = startIso },
            ["endAtUtc"] = new() { S = endIso },
            ["createdAtUtc"] = new() { N = now.ToString(CultureInfo.InvariantCulture) },
            ["createdAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) }
        };

        try
        {
            var transactItems = new List<TransactWriteItem>
            {
                new()
                {
                    Put = new Put
                    {
                        TableName = tableName,
                        Item = slotLock,
                        ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)"
                    }
                },
                new()
                {
                    Put = new Put
                    {
                        TableName = tableName,
                        Item = tutorBooking
                    }
                },
                new()
                {
                    Put = new Put
                    {
                        TableName = tableName,
                        Item = studentBooking
                    }
                }
            };
            transactItems.AddRange(_bookingTokenService.BuildHoldWrites(studentUserId, tutorUserId, bookingId, pricing, holdLedgerEntryId, DateTimeOffset.FromUnixTimeSeconds(now)));

            await _dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest
            {
                TransactItems = transactItems
            }, cancellationToken);
        }
        catch (TransactionCanceledException)
        {
            return null;
        }

        return ToBookingResponse(tutorBooking);
    }

    private static int CalculateCancellationRefundTokens(
        IReadOnlyDictionary<string, AttributeValue> bookingItem,
        DateTimeOffset nowUtc)
    {
        var tokenPrice = ReadInt(bookingItem, "studentTokenPrice");
        if (tokenPrice <= 0)
        {
            return 0;
        }

        var startAtUtc = DateTimeOffset.Parse(
            ReadString(bookingItem, "startAtUtc") ?? DateTimeOffset.MinValue.ToString("O", CultureInfo.InvariantCulture),
            CultureInfo.InvariantCulture).ToUniversalTime();

        if (startAtUtc - nowUtc.ToUniversalTime() < TimeSpan.FromHours(12))
        {
            return (int)Math.Floor(tokenPrice * 0.8m);
        }

        return tokenPrice;
    }

    private async Task<Dictionary<string, AttributeValue>?> FindBookingByIdAsync(
        string bookingId,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot find booking because DynamoDb:SchedulingTableName is missing.");
            return null;
        }

        var response = await _dynamoDb.ScanAsync(new ScanRequest
        {
            TableName = tableName,
            Limit = 50,
            FilterExpression = "entityType = :entityType AND bookingId = :bookingId",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":entityType"] = new() { S = "Booking" },
                [":bookingId"] = new() { S = bookingId }
            }
        }, cancellationToken);

        return response.Items.FirstOrDefault();
    }

    private async Task<Dictionary<string, AttributeValue>?> FindStudentBookingAsync(
        string studentUserId,
        string bookingId,
        CancellationToken cancellationToken)
    {
        var bookings = await QueryBookingItemsAsync(BuildStudentPk(studentUserId), cancellationToken);
        return bookings.FirstOrDefault(item =>
            string.Equals(ReadString(item, "bookingId"), bookingId, StringComparison.OrdinalIgnoreCase));
    }

    private static List<TransactWriteItem> BuildBookingStateUpdateWrites(
        string tableName,
        string tutorPk,
        string studentPk,
        string bookingSk,
        string status,
        string tokenStatus,
        string? captureLedgerEntryId,
        string? releaseLedgerEntryId,
        string? earningEntryId,
        long now)
    {
        var updateExpression = "SET #status = :status, tokenStatus = :tokenStatus, updatedAtUtc = :updatedAtUtc, updatedAtUtcIso = :updatedAtUtcIso";
        var values = new Dictionary<string, AttributeValue>
        {
            [":status"] = new() { S = status },
            [":tokenStatus"] = new() { S = tokenStatus },
            [":updatedAtUtc"] = new() { N = now.ToString(CultureInfo.InvariantCulture) },
            [":updatedAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) },
            [":held"] = new() { S = "HELD" }
        };

        if (!string.IsNullOrWhiteSpace(captureLedgerEntryId))
        {
            updateExpression += ", tokenCaptureLedgerEntryId = :captureLedgerEntryId";
            values[":captureLedgerEntryId"] = new AttributeValue { S = captureLedgerEntryId };
        }

        if (!string.IsNullOrWhiteSpace(releaseLedgerEntryId))
        {
            updateExpression += ", tokenReleaseLedgerEntryId = :releaseLedgerEntryId";
            values[":releaseLedgerEntryId"] = new AttributeValue { S = releaseLedgerEntryId };
        }

        if (!string.IsNullOrWhiteSpace(earningEntryId))
        {
            updateExpression += ", tutorEarningEntryId = :earningEntryId";
            values[":earningEntryId"] = new AttributeValue { S = earningEntryId };
        }

        return
        [
            new TransactWriteItem
            {
                Update = new Update
                {
                    TableName = tableName,
                    Key = BuildKey(tutorPk, bookingSk),
                    UpdateExpression = updateExpression,
                    ConditionExpression = "tokenStatus = :held",
                    ExpressionAttributeNames = new Dictionary<string, string> { ["#status"] = "status" },
                    ExpressionAttributeValues = values
                }
            },
            new TransactWriteItem
            {
                Update = new Update
                {
                    TableName = tableName,
                    Key = BuildKey(studentPk, bookingSk),
                    UpdateExpression = updateExpression,
                    ConditionExpression = "tokenStatus = :held",
                    ExpressionAttributeNames = new Dictionary<string, string> { ["#status"] = "status" },
                    ExpressionAttributeValues = values
                }
            }
        ];
    }

    private async Task<Dictionary<string, AttributeValue>?> FindTutorBookingAsync(
        string tutorUserId,
        string bookingId,
        CancellationToken cancellationToken)
    {
        var bookings = await QueryBookingItemsAsync(BuildTutorPk(tutorUserId), cancellationToken);
        return bookings.FirstOrDefault(item =>
            string.Equals(ReadString(item, "bookingId"), bookingId, StringComparison.OrdinalIgnoreCase));
    }

    private async Task<BookingResponse> UpdateBookingStatusAsync(
        IReadOnlyDictionary<string, AttributeValue> bookingItem,
        string status,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot update booking because DynamoDb:SchedulingTableName is missing.");
            throw new InvalidOperationException("Missing required configuration: DynamoDb:SchedulingTableName");
        }

        var tutorPk = ReadString(bookingItem, "PK") ?? BuildTutorPk(ReadString(bookingItem, "tutorUserId") ?? string.Empty);
        var studentPk = BuildStudentPk(ReadString(bookingItem, "studentUserId") ?? string.Empty);
        var bookingSk = ReadString(bookingItem, "SK") ?? BuildBookingSk(ReadString(bookingItem, "startAtUtc") ?? string.Empty, ReadString(bookingItem, "bookingId") ?? string.Empty);
        var slotSk = BuildSlotSk(ReadString(bookingItem, "startAtUtc") ?? string.Empty);
        var now = DateTimeUtc.NowUnixSeconds();

        if (string.Equals(status, "DECLINED", StringComparison.OrdinalIgnoreCase))
        {
            var releaseLedgerEntryId = Guid.NewGuid().ToString("N");
            var declineTransactItems = BuildBookingStateUpdateWrites(tableName, tutorPk, studentPk, bookingSk, "DECLINED", "RELEASED", null, releaseLedgerEntryId, null, now);
            declineTransactItems.Add(new TransactWriteItem
            {
                Delete = new Delete
                {
                    TableName = tableName,
                    Key = BuildKey(tutorPk, slotSk)
                }
            });
            declineTransactItems.AddRange(_bookingTokenService.BuildReleaseWrites(bookingItem, releaseLedgerEntryId, DateTimeOffset.FromUnixTimeSeconds(now), ReadInt(bookingItem, "studentTokenPrice")));

            await _dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest
            {
                TransactItems = declineTransactItems
            }, cancellationToken);

            var declined = CloneAttributes(bookingItem);
            declined["status"] = new AttributeValue { S = "DECLINED" };
            declined["tokenStatus"] = new AttributeValue { S = "RELEASED" };
            declined["tokenReleaseLedgerEntryId"] = new AttributeValue { S = releaseLedgerEntryId };
            declined["respondedAtUtc"] = new AttributeValue { N = now.ToString(CultureInfo.InvariantCulture) };
            declined["respondedAtUtcIso"] = new AttributeValue { S = DateTimeUtc.ToIsoUtc(now) };
            return ToBookingResponse(declined);
        }

        var expressionNames = new Dictionary<string, string>
        {
            ["#status"] = "status",
            ["#respondedAtUtc"] = "respondedAtUtc",
            ["#respondedAtUtcIso"] = "respondedAtUtcIso"
        };
        var expressionValues = new Dictionary<string, AttributeValue>
        {
            [":status"] = new() { S = status },
            [":respondedAtUtc"] = new() { N = now.ToString(CultureInfo.InvariantCulture) },
            [":respondedAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) },
            [":held"] = new() { S = "HELD" }
        };

        var transactItems = new List<TransactWriteItem>
        {
            new()
            {
                Update = new Update
                {
                    TableName = tableName,
                    Key = BuildKey(tutorPk, bookingSk),
                    UpdateExpression = "SET #status = :status, #respondedAtUtc = :respondedAtUtc, #respondedAtUtcIso = :respondedAtUtcIso",
                    ConditionExpression = "tokenStatus = :held",
                    ExpressionAttributeNames = expressionNames,
                    ExpressionAttributeValues = expressionValues
                }
            },
            new()
            {
                Update = new Update
                {
                    TableName = tableName,
                    Key = BuildKey(studentPk, bookingSk),
                    UpdateExpression = "SET #status = :status, #respondedAtUtc = :respondedAtUtc, #respondedAtUtcIso = :respondedAtUtcIso",
                    ConditionExpression = "tokenStatus = :held",
                    ExpressionAttributeNames = expressionNames,
                    ExpressionAttributeValues = expressionValues
                }
            }
        };

        await _dynamoDb.TransactWriteItemsAsync(new TransactWriteItemsRequest
        {
            TransactItems = transactItems
        }, cancellationToken);

        var updated = CloneAttributes(bookingItem);
        updated["status"] = new AttributeValue { S = status };
        updated["respondedAtUtc"] = new AttributeValue { N = now.ToString(CultureInfo.InvariantCulture) };
        updated["respondedAtUtcIso"] = new AttributeValue { S = DateTimeUtc.ToIsoUtc(now) };
        return ToBookingResponse(updated);
    }

    private async Task<IReadOnlyList<BookingResponse>> QueryBookingsAsync(
        string ownerPk,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot query bookings because DynamoDb:SchedulingTableName is missing.");
            return [];
        }

        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = tableName,
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :bookingPrefix)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = new() { S = ownerPk },
                [":bookingPrefix"] = new() { S = "BOOKING#" }
            },
            ScanIndexForward = true
        }, cancellationToken);

        return response.Items.Select(ToBookingResponse).ToArray();
    }

    private async Task<IReadOnlyList<Dictionary<string, AttributeValue>>> QueryBookingItemsAsync(
        string ownerPk,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot query bookings because DynamoDb:SchedulingTableName is missing.");
            return [];
        }

        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = tableName,
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :bookingPrefix)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = new() { S = ownerPk },
                [":bookingPrefix"] = new() { S = "BOOKING#" }
            },
            ScanIndexForward = true
        }, cancellationToken);

        return response.Items;
    }

    private async Task<string?> GetStudentDisplayNameAsync(
        string studentUserId,
        CancellationToken cancellationToken)
    {
        var tableName = _dynamoDbOptions.StudentsTableName;
        if (string.IsNullOrWhiteSpace(tableName))
        {
            return null;
        }

        var response = await _dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = tableName,
            ConsistentRead = true,
            Key = BuildKey($"USER#{studentUserId}", "PROFILE")
        }, cancellationToken);

        return ReadString(response.Item, "displayName");
    }

    private async Task<IReadOnlySet<string>> GetBookedSlotStartsAsync(
        string tutorUserId,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot query slot locks because DynamoDb:SchedulingTableName is missing.");
            return new HashSet<string>(StringComparer.Ordinal);
        }

        var response = await _dynamoDb.QueryAsync(new QueryRequest
        {
            TableName = tableName,
            KeyConditionExpression = "PK = :pk AND begins_with(SK, :slotPrefix)",
            ExpressionAttributeValues = new Dictionary<string, AttributeValue>
            {
                [":pk"] = new() { S = BuildTutorPk(tutorUserId) },
                [":slotPrefix"] = new() { S = "SLOT#" }
            }
        }, cancellationToken);

        return response.Items
            .Select(item => ReadString(item, "startAtUtc"))
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Select(value => value!)
            .ToHashSet(StringComparer.Ordinal);
    }

    private async Task<Dictionary<string, AttributeValue>?> GetAvailabilityItemAsync(
        string tutorUserId,
        CancellationToken cancellationToken)
    {
        var tableName = ResolveSchedulingTableName();
        if (string.IsNullOrWhiteSpace(tableName))
        {
            _logger.LogError("Cannot load availability because DynamoDb:SchedulingTableName is missing.");
            return null;
        }

        var response = await _dynamoDb.GetItemAsync(new GetItemRequest
        {
            TableName = tableName,
            ConsistentRead = true,
            Key = new Dictionary<string, AttributeValue>
            {
                ["PK"] = new() { S = BuildTutorPk(tutorUserId) },
                ["SK"] = new() { S = AvailabilitySk }
            }
        }, cancellationToken);

        return response.Item is { Count: > 0 } ? response.Item : null;
    }

    private static IReadOnlyList<SlotResponse> BuildSlots(
        string tutorUserId,
        IReadOnlyList<AvailabilityBlock> blocks,
        IReadOnlySet<string> bookedSlotStarts,
        DateTimeOffset fromUtc,
        DateTimeOffset toUtc,
        int durationMinutes)
    {
        var slots = new List<SlotResponse>();
        foreach (var timezoneGroup in blocks.GroupBy(block => block.Timezone))
        {
            var timezone = ResolveTimeZone(timezoneGroup.Key);
            var fromLocal = TimeZoneInfo.ConvertTime(fromUtc, timezone).Date;
            var toLocal = TimeZoneInfo.ConvertTime(toUtc, timezone).Date.AddDays(1);

            for (var date = fromLocal; date <= toLocal; date = date.AddDays(1))
            {
                foreach (var block in timezoneGroup.Where(block => block.DayOfWeek == date.DayOfWeek))
                {
                    var current = date.Add(block.StartTime.ToTimeSpan());
                    var blockEnd = date.Add(block.EndTime.ToTimeSpan());

                    while (current.AddMinutes(durationMinutes) <= blockEnd)
                    {
                        if (!timezone.IsInvalidTime(current))
                        {
                            var start = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(current, DateTimeKind.Unspecified), timezone);
                            var startOffset = new DateTimeOffset(start, TimeSpan.Zero);
                            var endOffset = startOffset.AddMinutes(durationMinutes);
                            var startIso = ToUtcIso(startOffset);

                            if (startOffset >= fromUtc
                                && endOffset <= toUtc
                                && startOffset > DateTimeOffset.UtcNow
                                && !bookedSlotStarts.Contains(startIso))
                            {
                                slots.Add(new SlotResponse(
                                    TutorUserId: tutorUserId,
                                    StartAtUtc: startOffset,
                                    EndAtUtc: endOffset,
                                    DurationMinutes: durationMinutes,
                                    Timezone: block.Timezone,
                                    DayOfWeek: block.DayOfWeek.ToString().ToUpperInvariant()));
                            }
                        }

                        current = current.AddMinutes(durationMinutes);
                    }
                }
            }
        }

        return slots
            .DistinctBy(slot => slot.StartAtUtc)
            .OrderBy(slot => slot.StartAtUtc)
            .ToArray();
    }

    private static TimeZoneInfo ResolveTimeZone(string timezone)
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(timezone);
        }
        catch (TimeZoneNotFoundException) when (string.Equals(timezone, "Australia/Sydney", StringComparison.OrdinalIgnoreCase))
        {
            return TimeZoneInfo.FindSystemTimeZoneById("AUS Eastern Standard Time");
        }
    }

    private string ResolveSchedulingTableName()
    {
        return _dynamoDbOptions.SchedulingTableName ?? string.Empty;
    }

    private static List<AvailabilityBlock> NormalizeAvailabilityBlocks(
        IReadOnlyList<AvailabilityBlockRequest>? blocks)
    {
        if (blocks is null)
        {
            return [];
        }

        return blocks
            .Select(TryNormalizeAvailabilityBlock)
            .Where(block => block is not null)
            .Select(block => block!)
            .DistinctBy(block => $"{block.DayOfWeek}:{block.StartTime}:{block.EndTime}:{block.Timezone}")
            .ToList();
    }

    private static AvailabilityBlock? TryNormalizeAvailabilityBlock(AvailabilityBlockRequest request)
    {
        if (!Enum.TryParse<DayOfWeek>(request.DayOfWeek, ignoreCase: true, out var dayOfWeek))
        {
            return null;
        }

        if (!TimeOnly.TryParse(request.StartTime, CultureInfo.InvariantCulture, out var startTime)
            || !TimeOnly.TryParse(request.EndTime, CultureInfo.InvariantCulture, out var endTime)
            || endTime <= startTime)
        {
            return null;
        }

        var timezone = string.IsNullOrWhiteSpace(request.Timezone)
            ? "Australia/Sydney"
            : request.Timezone.Trim();

        return new AvailabilityBlock(
            DayOfWeek: dayOfWeek,
            StartTime: startTime,
            EndTime: endTime,
            Timezone: timezone);
    }

    private static AttributeValue ToAvailabilityBlockAttribute(AvailabilityBlock block)
    {
        return new AttributeValue
        {
            M = new Dictionary<string, AttributeValue>
            {
                ["dayOfWeek"] = new() { S = block.DayOfWeek.ToString().ToUpperInvariant() },
                ["startTime"] = new() { S = block.StartTime.ToString("HH:mm", CultureInfo.InvariantCulture) },
                ["endTime"] = new() { S = block.EndTime.ToString("HH:mm", CultureInfo.InvariantCulture) },
                ["timezone"] = new() { S = block.Timezone }
            }
        };
    }

    private static IReadOnlyList<AvailabilityBlock> ReadAvailabilityBlocks(
        IReadOnlyDictionary<string, AttributeValue>? item)
    {
        if (item is null
            || !item.TryGetValue("blocks", out var value)
            || value.L is null
            || value.L.Count == 0)
        {
            return [];
        }

        return value.L
            .Select(attribute => attribute.M)
            .Where(map => map is not null)
            .Select(map => TryNormalizeAvailabilityBlock(new AvailabilityBlockRequest
            {
                DayOfWeek = ReadString(map, "dayOfWeek"),
                StartTime = ReadString(map, "startTime"),
                EndTime = ReadString(map, "endTime"),
                Timezone = ReadString(map, "timezone")
            }))
            .Where(block => block is not null)
            .Select(block => block!)
            .ToArray();
    }

    private static BookingResponse ToBookingResponse(IReadOnlyDictionary<string, AttributeValue> item)
    {
        return new BookingResponse(
            BookingId: ReadString(item, "bookingId") ?? string.Empty,
            StudentUserId: ReadString(item, "studentUserId") ?? string.Empty,
            TutorUserId: ReadString(item, "tutorUserId") ?? string.Empty,
            SubjectId: ReadString(item, "subjectId") ?? string.Empty,
            SubjectName: ReadString(item, "subjectName"),
            Level: ReadString(item, "level") ?? string.Empty,
            SessionType: ReadString(item, "sessionType"),
            StartAtUtc: DateTimeOffset.Parse(ReadString(item, "startAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture),
            EndAtUtc: DateTimeOffset.Parse(ReadString(item, "endAtUtc") ?? DateTimeOffset.MinValue.ToString("O"), CultureInfo.InvariantCulture),
            DurationMinutes: ReadInt(item, "durationMinutes"),
            Status: ReadString(item, "status") ?? string.Empty,
            TokenStatus: ReadString(item, "tokenStatus"),
            StudentTokenPrice: ReadInt(item, "studentTokenPrice"),
            TutorPayoutTokens: ReadInt(item, "tutorPayoutTokens"),
            PlatformFeeTokens: ReadInt(item, "platformFeeTokens"),
            PricingId: ReadString(item, "pricingId"),
            StudentEmail: ReadString(item, "studentEmail"),
            StudentDisplayName: ReadString(item, "studentDisplayName"));
    }

    private static int ReadInt(IReadOnlyDictionary<string, AttributeValue> item, string name)
    {
        return item.TryGetValue(name, out var value)
            && int.TryParse(value.N, NumberStyles.Integer, CultureInfo.InvariantCulture, out var result)
            ? result
            : 0;
    }

    private static string? ReadString(IReadOnlyDictionary<string, AttributeValue>? item, string name)
    {
        return item is not null
            && item.TryGetValue(name, out var value)
            && !string.IsNullOrWhiteSpace(value.S)
            ? value.S
            : null;
    }

    private static Dictionary<string, AttributeValue> CloneAttributes(
        IReadOnlyDictionary<string, AttributeValue> item)
    {
        return item.ToDictionary(
            pair => pair.Key,
            pair => CloneAttribute(pair.Value));
    }

    private static AttributeValue CloneAttribute(AttributeValue value)
    {
        if (!string.IsNullOrEmpty(value.S))
        {
            return new AttributeValue { S = value.S };
        }

        if (!string.IsNullOrEmpty(value.N))
        {
            return new AttributeValue { N = value.N };
        }

        if (value.L is { Count: > 0 })
        {
            return new AttributeValue { L = value.L.Select(CloneAttribute).ToList() };
        }

        if (value.M is { Count: > 0 })
        {
            return new AttributeValue
            {
                M = value.M.ToDictionary(pair => pair.Key, pair => CloneAttribute(pair.Value))
            };
        }

        if (value.IsBOOLSet)
        {
            return new AttributeValue { BOOL = value.BOOL };
        }

        if (value.NULL)
        {
            return new AttributeValue { NULL = true };
        }

        return new AttributeValue { NULL = true };
    }

    private static Dictionary<string, AttributeValue> BuildKey(string pk, string sk)
    {
        return new Dictionary<string, AttributeValue>
        {
            ["PK"] = new() { S = pk },
            ["SK"] = new() { S = sk }
        };
    }

    private static string BuildTutorPk(string tutorUserId)
    {
        return $"TUTOR#{tutorUserId}";
    }

    private static string BuildStudentPk(string studentUserId)
    {
        return $"STUDENT#{studentUserId}";
    }

    private static string BuildBookingSk(string startAtUtcIso, string bookingId)
    {
        return $"BOOKING#{startAtUtcIso}#{bookingId}";
    }

    private static string BuildSlotSk(string startAtUtcIso)
    {
        return $"SLOT#{startAtUtcIso}";
    }

    private static string ToUtcIso(DateTimeOffset value)
    {
        return value.ToUniversalTime().UtcDateTime.ToString("O", CultureInfo.InvariantCulture);
    }

    private static string? NormalizeBookingStatus(string? status)
    {
        var normalized = status?.Trim().ToUpperInvariant();
        return normalized is "CONFIRMED" or "DECLINED" ? normalized : null;
    }

    public sealed class UpdateTutorAvailabilityRequest
    {
        [JsonPropertyName("blocks")]
        public IReadOnlyList<AvailabilityBlockRequest>? Blocks { get; init; }
    }

    public sealed class AvailabilityBlockRequest
    {
        [JsonPropertyName("dayOfWeek")]
        public string? DayOfWeek { get; init; }

        [JsonPropertyName("startTime")]
        public string? StartTime { get; init; }

        [JsonPropertyName("endTime")]
        public string? EndTime { get; init; }

        [JsonPropertyName("timezone")]
        public string? Timezone { get; init; }
    }

    public sealed class CreateBookingRequest
    {
        [JsonPropertyName("tutorUserId")]
        public string? TutorUserId { get; init; }

        [JsonPropertyName("subjectId")]
        public string? SubjectId { get; init; }

        [JsonPropertyName("subjectName")]
        public string? SubjectName { get; init; }

        [JsonPropertyName("level")]
        public string? Level { get; init; }

        [JsonPropertyName("sessionType")]
        public string? SessionType { get; init; }

        [JsonPropertyName("startAtUtc")]
        public DateTimeOffset StartAtUtc { get; init; }

        [JsonPropertyName("durationMinutes")]
        public int? DurationMinutes { get; init; }
    }

    public sealed class UpdateBookingStatusRequest
    {
        [JsonPropertyName("status")]
        public string? Status { get; init; }
    }

    public sealed record AvailabilityBlock(
        DayOfWeek DayOfWeek,
        TimeOnly StartTime,
        TimeOnly EndTime,
        string Timezone);

    public sealed record TutorAvailabilityResponse(
        string TutorUserId,
        IReadOnlyList<AvailabilityBlock> Blocks);

    public sealed record SlotResponse(
        string TutorUserId,
        DateTimeOffset StartAtUtc,
        DateTimeOffset EndAtUtc,
        int DurationMinutes,
        string Timezone,
        string DayOfWeek);

    public sealed record SlotsResponse(
        string TutorUserId,
        DateTimeOffset FromUtc,
        DateTimeOffset ToUtc,
        int DurationMinutes,
        IReadOnlyList<SlotResponse> Slots);

    public sealed record BookingResponse(
        string BookingId,
        string StudentUserId,
        string TutorUserId,
        string SubjectId,
        string? SubjectName,
        string Level,
        string? SessionType,
        DateTimeOffset StartAtUtc,
        DateTimeOffset EndAtUtc,
        int DurationMinutes,
        string Status,
        string? TokenStatus,
        int StudentTokenPrice,
        int TutorPayoutTokens,
        int PlatformFeeTokens,
        string? PricingId,
        string? StudentEmail,
        string? StudentDisplayName);

    public sealed record BookingsResponse(IReadOnlyList<BookingResponse> Bookings);
}
