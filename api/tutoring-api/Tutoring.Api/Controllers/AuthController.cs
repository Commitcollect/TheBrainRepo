using Amazon.DynamoDBv2;
using Amazon.DynamoDBv2.Model;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Cryptography;
using System.Text.Json.Serialization;
using TutoringApi.Configuration;
using TutoringApi.Helpers;

namespace TutoringApi.Controllers;

[ApiController]
[Route("auth")]
public sealed class AuthController : ControllerBase
{
    private const string UserProfileSk = "PROFILE";
    private const string SessionSk = "META";
    private const string DefaultSessionRole = "STUDENT";

    private readonly IAmazonDynamoDB _dynamoDb;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly AuthOptions _authOptions;
    private readonly CognitoOptions _cognitoOptions;
    private readonly IConfiguration _configuration;
    private readonly DynamoDbOptions _dynamoDbOptions;
    private readonly FrontendAppOptions _frontendAppOptions;
    private readonly ILogger<AuthController> _logger;

    public AuthController(
        IAmazonDynamoDB dynamoDb,
        IHttpClientFactory httpClientFactory,
        IOptions<AuthOptions> authOptions,
        IOptions<CognitoOptions> cognitoOptions,
        IConfiguration configuration,
        IOptions<DynamoDbOptions> dynamoDbOptions,
        IOptions<FrontendAppOptions> frontendAppOptions,
        ILogger<AuthController> logger)
    {
        _dynamoDb = dynamoDb;
        _httpClientFactory = httpClientFactory;
        _authOptions = authOptions.Value;
        _cognitoOptions = cognitoOptions.Value;
        _configuration = configuration;
        _dynamoDbOptions = dynamoDbOptions.Value;
        _frontendAppOptions = frontendAppOptions.Value;
        _logger = logger;
    }

    [HttpGet("login")]
    public IActionResult Login()
    {
        var missing = MissingLoginConfig();
        if (missing.Length > 0)
        {
            return MissingConfig(missing);
        }

        var query = new Dictionary<string, string?>
        {
            ["client_id"] = _cognitoOptions.ClientId,
            ["response_type"] = "code",
            ["scope"] = "openid email",
            ["redirect_uri"] = _cognitoOptions.RedirectUri
        };

        var authorizeUrl = Microsoft.AspNetCore.WebUtilities.QueryHelpers.AddQueryString(
            _cognitoOptions.AuthorizeUrl,
            query);

        return Redirect(authorizeUrl);
    }

    [HttpGet("callback")]
    public async Task<IActionResult> Callback(
        [FromQuery] string? code,
        [FromQuery] string? error,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(error))
        {
            return BadRequest($"Cognito returned an OAuth error: {error}");
        }

        if (string.IsNullOrWhiteSpace(code))
        {
            return BadRequest("Missing authorization code.");
        }

        var missing = MissingCallbackConfig();
        if (missing.Length > 0)
        {
            return MissingConfig(missing);
        }

        var tokenResponse = await ExchangeCodeForTokensAsync(code, cancellationToken);
        if (string.IsNullOrWhiteSpace(tokenResponse.IdToken))
        {
            return Problem("Cognito token response did not include id_token.");
        }

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(tokenResponse.IdToken);
        var cognitoSubject = jwt.Claims.FirstOrDefault(c => c.Type == "sub")?.Value;
        if (string.IsNullOrWhiteSpace(cognitoSubject))
        {
            return Problem("id_token missing sub claim.");
        }

        var userId = cognitoSubject;
        var email = jwt.Claims.FirstOrDefault(c => c.Type == "email")?.Value?.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(email))
        {
            email = null;
        }

        await UpsertUserProfileAsync(userId, email, cancellationToken);

        var sessionId = CreateSessionId();
        var expiresAtUtc = DateTimeUtc.AddDaysUnixSeconds(_authOptions.SessionDays);
        await CreateSessionAsync(sessionId, userId, email, expiresAtUtc, cancellationToken);

        Response.Cookies.Append(_authOptions.CookieName, sessionId, BuildCookieOptions(expiresAtUtc));

        return Redirect($"{ResolveFrontendBaseUrl().TrimEnd('/')}/?login=success");
    }

    [HttpGet("logout")]
    public async Task<IActionResult> Logout(CancellationToken cancellationToken)
    {
        var cookieName = string.IsNullOrWhiteSpace(_authOptions.CookieName)
            ? "tutoring_session"
            : _authOptions.CookieName;
        var sessionId = Request.Cookies[cookieName];

        if (!string.IsNullOrWhiteSpace(sessionId))
        {
            await DeleteSessionBestEffortAsync(sessionId, cancellationToken);
        }

        Response.Cookies.Delete(cookieName, BuildDeleteCookieOptions());

        var frontendBaseUrl = string.IsNullOrWhiteSpace(_frontendAppOptions.BaseUrl)
            ? _configuration["Frontend:BaseUrl"] ?? "/"
            : _frontendAppOptions.BaseUrl;

        if (string.IsNullOrWhiteSpace(_cognitoOptions.LogoutUrl)
            || string.IsNullOrWhiteSpace(_cognitoOptions.ClientId))
        {
            return Redirect(frontendBaseUrl);
        }

        var logoutUrl = Microsoft.AspNetCore.WebUtilities.QueryHelpers.AddQueryString(
            _cognitoOptions.LogoutUrl,
            new Dictionary<string, string?>
            {
                ["client_id"] = _cognitoOptions.ClientId,
                ["logout_uri"] = frontendBaseUrl
            });

        return Redirect(logoutUrl);
    }

    private async Task<CognitoTokenResponse> ExchangeCodeForTokensAsync(
        string code,
        CancellationToken cancellationToken)
    {
        var client = _httpClientFactory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, _cognitoOptions.TokenEndpoint)
        {
            Content = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "authorization_code",
                ["client_id"] = _cognitoOptions.ClientId,
                ["code"] = code,
                ["redirect_uri"] = _cognitoOptions.RedirectUri
            })
        };

        using var response = await client.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            _logger.LogWarning(
                "Cognito token exchange failed with status {StatusCode}: {Body}",
                response.StatusCode,
                body);
            throw new InvalidOperationException("Cognito token exchange failed.");
        }

        var tokenResponse = await response.Content.ReadFromJsonAsync<CognitoTokenResponse>(
            cancellationToken: cancellationToken);

        return tokenResponse ?? new CognitoTokenResponse();
    }

    private async Task UpsertUserProfileAsync(string userId, string? email, CancellationToken cancellationToken)
    {
        var now = DateTimeUtc.NowUnixSeconds();
        var item = new Dictionary<string, AttributeValue>
        {
            ["PK"] = new() { S = BuildUserPk(userId) },
            ["SK"] = new() { S = UserProfileSk },
            ["entityType"] = new() { S = "StudentProfile" },
            ["userId"] = new() { S = userId },
            ["createdAtUtc"] = new() { N = now.ToString() },
            ["createdAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) },
            ["updatedAtUtc"] = new() { N = now.ToString() },
            ["updatedAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) }
        };

        if (!string.IsNullOrWhiteSpace(email))
        {
            item["email"] = new AttributeValue { S = email };
            item["GSI1PK"] = new AttributeValue { S = $"EMAIL#{email}" };
            item["GSI1SK"] = new AttributeValue { S = BuildUserPk(userId) };
        }

        try
        {
            await _dynamoDb.PutItemAsync(new PutItemRequest
            {
                TableName = ResolveStudentsTableName(),
                Item = item,
                ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)"
            }, cancellationToken);
        }
        catch (ConditionalCheckFailedException)
        {
            await UpdateExistingUserProfileAsync(userId, email, now, cancellationToken);
        }
    }

    private async Task UpdateExistingUserProfileAsync(
        string userId,
        string? email,
        long now,
        CancellationToken cancellationToken)
    {
        var expressionNames = new Dictionary<string, string>
        {
            ["#updatedAtUtc"] = "updatedAtUtc",
            ["#updatedAtUtcIso"] = "updatedAtUtcIso"
        };
        var expressionValues = new Dictionary<string, AttributeValue>
        {
            [":updatedAtUtc"] = new() { N = now.ToString() },
            [":updatedAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(now) }
        };
        var updates = new List<string>
        {
            "#updatedAtUtc = :updatedAtUtc",
            "#updatedAtUtcIso = :updatedAtUtcIso"
        };

        if (!string.IsNullOrWhiteSpace(email))
        {
            expressionNames["#email"] = "email";
            expressionNames["#gsi1pk"] = "GSI1PK";
            expressionNames["#gsi1sk"] = "GSI1SK";
            expressionValues[":email"] = new AttributeValue { S = email };
            expressionValues[":gsi1pk"] = new AttributeValue { S = $"EMAIL#{email}" };
            expressionValues[":gsi1sk"] = new AttributeValue { S = BuildUserPk(userId) };
            updates.Insert(0, "#email = if_not_exists(#email, :email)");
            updates.Insert(1, "#gsi1pk = if_not_exists(#gsi1pk, :gsi1pk)");
            updates.Insert(2, "#gsi1sk = if_not_exists(#gsi1sk, :gsi1sk)");
        }

        await _dynamoDb.UpdateItemAsync(new UpdateItemRequest
        {
            TableName = ResolveStudentsTableName(),
            Key = new Dictionary<string, AttributeValue>
            {
                ["PK"] = new() { S = BuildUserPk(userId) },
                ["SK"] = new() { S = UserProfileSk }
            },
            UpdateExpression = $"SET {string.Join(", ", updates)}",
            ExpressionAttributeNames = expressionNames,
            ExpressionAttributeValues = expressionValues
        }, cancellationToken);
    }

    private async Task CreateSessionAsync(
        string sessionId,
        string userId,
        string? email,
        long expiresAtUtc,
        CancellationToken cancellationToken)
    {
        var createdAtUtc = DateTimeUtc.NowUnixSeconds();
        var item = new Dictionary<string, AttributeValue>
        {
            ["PK"] = new() { S = BuildSessionPk(sessionId) },
            ["SK"] = new() { S = SessionSk },
            ["entityType"] = new() { S = "Session" },
            ["sessionId"] = new() { S = sessionId },
            ["userId"] = new() { S = userId },
            ["role"] = new() { S = DefaultSessionRole },
            ["createdAtUtc"] = new() { N = createdAtUtc.ToString() },
            ["createdAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(createdAtUtc) },
            ["expiresAtUtc"] = new() { N = expiresAtUtc.ToString() },
            ["expiresAtUtcIso"] = new() { S = DateTimeUtc.ToIsoUtc(expiresAtUtc) },
            ["ttlEpoch"] = new() { N = expiresAtUtc.ToString() },
            ["GSI1PK"] = new() { S = BuildUserPk(userId) },
            ["GSI1SK"] = new() { S = BuildSessionPk(sessionId) }
        };

        if (!string.IsNullOrWhiteSpace(email))
        {
            item["email"] = new AttributeValue { S = email };
        }

        await _dynamoDb.PutItemAsync(new PutItemRequest
        {
            TableName = ResolveIdentityTableName(),
            Item = item,
            ConditionExpression = "attribute_not_exists(PK) AND attribute_not_exists(SK)"
        }, cancellationToken);
    }

    private async Task DeleteSessionBestEffortAsync(string sessionId, CancellationToken cancellationToken)
    {
        try
        {
            await _dynamoDb.DeleteItemAsync(new DeleteItemRequest
            {
                TableName = ResolveIdentityTableName(),
                Key = new Dictionary<string, AttributeValue>
                {
                    ["PK"] = new() { S = BuildSessionPk(sessionId) },
                    ["SK"] = new() { S = SessionSk }
                }
            }, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Best-effort session delete failed during logout.");
        }
    }

    private CookieOptions BuildCookieOptions(long expiresAtUtc)
    {
        var options = new CookieOptions
        {
            HttpOnly = true,
            Secure = true,
            SameSite = SameSiteMode.None,
            Path = "/",
            Expires = DateTimeOffset.FromUnixTimeSeconds(expiresAtUtc)
        };

        if (!string.IsNullOrWhiteSpace(_authOptions.CookieDomain))
        {
            options.Domain = _authOptions.CookieDomain;
        }

        return options;
    }

    private CookieOptions BuildDeleteCookieOptions()
    {
        var options = new CookieOptions
        {
            Secure = true,
            SameSite = SameSiteMode.None,
            Path = "/"
        };

        if (!string.IsNullOrWhiteSpace(_authOptions.CookieDomain))
        {
            options.Domain = _authOptions.CookieDomain;
        }

        return options;
    }

    private string[] MissingLoginConfig()
    {
        return Required(
            ("Cognito:AuthorizeUrl", _cognitoOptions.AuthorizeUrl),
            ("Cognito:ClientId", _cognitoOptions.ClientId),
            ("Cognito:RedirectUri", _cognitoOptions.RedirectUri));
    }

    private string[] MissingCallbackConfig()
    {
        return Required(
            ("Cognito:TokenEndpoint", _cognitoOptions.TokenEndpoint),
            ("Cognito:ClientId", _cognitoOptions.ClientId),
            ("Cognito:RedirectUri", _cognitoOptions.RedirectUri),
            ("FrontendApp:BaseUrl or Frontend:BaseUrl", ResolveFrontendBaseUrl()),
            ("DynamoDb:IdentityTableName", ResolveIdentityTableName()),
            ("DynamoDb:StudentsTableName", ResolveStudentsTableName()),
            ("Auth:CookieName", _authOptions.CookieName));
    }

    private IActionResult MissingConfig(IReadOnlyCollection<string> missing)
    {
        return Problem($"Missing required configuration: {string.Join(", ", missing)}");
    }

    private string ResolveIdentityTableName()
    {
        return _dynamoDbOptions.IdentityTableName;
    }

    private string ResolveStudentsTableName()
    {
        return _dynamoDbOptions.StudentsTableName ?? string.Empty;
    }

    private string ResolveFrontendBaseUrl()
    {
        if (!string.IsNullOrWhiteSpace(_frontendAppOptions.BaseUrl))
        {
            return _frontendAppOptions.BaseUrl;
        }

        return _configuration["Frontend:BaseUrl"] ?? string.Empty;
    }

    private static string CreateSessionId()
    {
        return Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
    }

    private static string BuildUserPk(string userId)
    {
        return $"USER#{userId}";
    }

    private static string BuildSessionPk(string sessionId)
    {
        return $"SESSION#{sessionId}";
    }

    private static string[] Required(params (string Name, string? Value)[] values)
    {
        return values
            .Where(value => string.IsNullOrWhiteSpace(value.Value))
            .Select(value => value.Name)
            .ToArray();
    }

    private sealed class CognitoTokenResponse
    {
        [JsonPropertyName("id_token")]
        public string? IdToken { get; init; }
    }
}
