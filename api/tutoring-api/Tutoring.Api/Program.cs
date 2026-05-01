using Amazon.DynamoDBv2;
using Amazon.Lambda.AspNetCoreServer.Hosting;
using TutoringApi.Configuration;
using TutoringApi.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Configuration.AddEnvironmentVariables();

builder.Services
    .AddOptions<DynamoDbOptions>()
    .Bind(builder.Configuration.GetSection(DynamoDbOptions.SectionName))
    .Validate(options => !string.IsNullOrWhiteSpace(options.TableName) || !string.IsNullOrWhiteSpace(options.IdentityTableName),
        "DynamoDb__TableName is required.")
    .ValidateOnStart();

builder.Services
    .AddOptions<AuthOptions>()
    .Bind(builder.Configuration.GetSection(AuthOptions.SectionName))
    .Validate(options => !string.IsNullOrWhiteSpace(options.CookieName),
        "Auth__CookieName is required.")
    .Validate(options => options.SessionDays > 0,
        "Auth__SessionDays must be greater than zero.")
    .ValidateOnStart();

builder.Services.Configure<CognitoOptions>(builder.Configuration.GetSection(CognitoOptions.SectionName));
builder.Services.Configure<FrontendAppOptions>(builder.Configuration.GetSection(FrontendAppOptions.SectionName));

builder.Services.AddControllers();
builder.Services.AddHttpClient();
builder.Services.AddAWSLambdaHosting(LambdaEventSource.HttpApi);

builder.Services.AddSingleton<IAmazonDynamoDB>(_ => new AmazonDynamoDBClient());
builder.Services.AddScoped<ISessionResolver, DynamoSessionResolver>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        var frontendBaseUrl = builder.Configuration["FrontendApp:BaseUrl"];

        if (!string.IsNullOrWhiteSpace(frontendBaseUrl))
        {
            policy
                .WithOrigins(frontendBaseUrl)
                .AllowCredentials()
                .AllowAnyHeader()
                .AllowAnyMethod();
            return;
        }

        policy.AllowAnyHeader().AllowAnyMethod();
    });
});

var app = builder.Build();

app.UseRouting();
app.UseCors("Frontend");
app.UseAuthorization();
app.MapControllers();

app.Run();
