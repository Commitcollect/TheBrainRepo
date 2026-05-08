using Amazon.DynamoDBv2;
using Amazon.Lambda.AspNetCoreServer.Hosting;
using TutoringApi.Configuration;
using TutoringApi.Repositories;
using TutoringApi.Services;
using TutoringApi.Services.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Configuration.AddEnvironmentVariables();

builder.Services
    .AddOptions<DynamoDbOptions>()
    .Bind(builder.Configuration.GetSection(DynamoDbOptions.SectionName))
    .Validate(options => !string.IsNullOrWhiteSpace(options.IdentityTableName),
        "DynamoDb__IdentityTableName is required.")
    .Validate(options => !string.IsNullOrWhiteSpace(options.StudentsTableName),
        "DynamoDb__StudentsTableName is required.")
    .Validate(options => !string.IsNullOrWhiteSpace(options.TutorsTableName),
        "DynamoDb__TutorsTableName is required.")
    .Validate(options => !string.IsNullOrWhiteSpace(options.SchedulingTableName),
        "DynamoDb__SchedulingTableName is required.")
    .Validate(options => !string.IsNullOrWhiteSpace(options.TokenLedgerTableName),
        "DynamoDb__TokenLedgerTableName is required.")
    .Validate(options => !string.IsNullOrWhiteSpace(options.TutorPricingTableName),
        "DynamoDb__TutorPricingTableName is required.")
    .Validate(options => !string.IsNullOrWhiteSpace(options.ResolvedBookingsTableName),
        "DynamoDb__BookingsTableName or DynamoDb__SchedulingTableName is required.")
    .ValidateOnStart();

builder.Services
    .AddOptions<AuthOptions>()
    .Bind(builder.Configuration.GetSection(AuthOptions.SectionName))
    .PostConfigure(options =>
    {
        var legacyCookieName = builder.Configuration["Session:CookieName"];
        if (!string.IsNullOrWhiteSpace(legacyCookieName)
            && string.Equals(options.CookieName, "tutoring_session", StringComparison.Ordinal))
        {
            options.CookieName = legacyCookieName;
        }

        if (builder.Configuration.GetValue<int?>("Session:TtlDays") is { } legacyTtlDays
            && legacyTtlDays > 0
            && options.SessionDays == 30)
        {
            options.SessionDays = legacyTtlDays;
        }
    })
    .Validate(options => !string.IsNullOrWhiteSpace(options.CookieName),
        "Auth__CookieName is required.")
    .Validate(options => options.SessionDays > 0,
        "Auth__SessionDays must be greater than zero.")
    .ValidateOnStart();

builder.Services.Configure<CognitoOptions>(builder.Configuration.GetSection(CognitoOptions.SectionName));
builder.Services.Configure<FrontendAppOptions>(builder.Configuration.GetSection(FrontendAppOptions.SectionName));
builder.Services
    .AddOptions<BookingWorkflowOptions>()
    .Bind(builder.Configuration.GetSection(BookingWorkflowOptions.SectionName))
    .Validate(options => options.TutorResponseTokenTtlHours > 0,
        "Booking__TutorResponseTokenTtlHours must be greater than zero.")
    .ValidateOnStart();
builder.Services
    .AddOptions<BackendApiOptions>()
    .Bind(builder.Configuration.GetSection(BackendApiOptions.SectionName))
    .Validate(options =>
        !builder.Configuration.GetValue<bool>("Email:Enabled") || !string.IsNullOrWhiteSpace(options.BaseUrl),
        "BackendApi__BaseUrl is required when Email__Enabled is true.")
    .ValidateOnStart();
builder.Services
    .AddOptions<EmailOptions>()
    .Bind(builder.Configuration.GetSection(EmailOptions.SectionName))
    .Validate(options =>
        !options.Enabled ||
        (!string.IsNullOrWhiteSpace(options.Provider) && !string.IsNullOrWhiteSpace(options.FromAddress)),
        "Email__Provider and Email__FromAddress are required when Email__Enabled is true.")
    .Validate(options =>
        !options.Enabled || string.Equals(options.Provider, "SES", StringComparison.OrdinalIgnoreCase),
        "Only Email__Provider=SES is currently supported when Email__Enabled is true.")
    .ValidateOnStart();
builder.Services
    .AddOptions<AwsSesOptions>()
    .Bind(builder.Configuration.GetSection(AwsSesOptions.SectionName))
    .Validate(options =>
        !builder.Configuration.GetValue<bool>("Email:Enabled") || !string.IsNullOrWhiteSpace(options.Region),
        "AwsSes__Region is required when Email__Enabled is true.")
    .ValidateOnStart();
builder.Services
    .AddOptions<GoogleCalendarOptions>()
    .Bind(builder.Configuration.GetSection(GoogleCalendarOptions.SectionName))
    .Validate(options =>
        !options.Enabled ||
        (!string.IsNullOrWhiteSpace(options.CalendarId) && !string.IsNullOrWhiteSpace(options.CredentialsSecretName)),
        "GoogleCalendar__CalendarId and GoogleCalendar__CredentialsSecretName are required when GoogleCalendar__Enabled is true.")
    .ValidateOnStart();

builder.Services.AddControllers();
builder.Services.AddHttpClient();
builder.Services.AddAWSLambdaHosting(LambdaEventSource.HttpApi);

builder.Services.AddSingleton<IAmazonDynamoDB>(_ => new AmazonDynamoDBClient());
builder.Services.AddScoped<ISessionResolver, DynamoSessionResolver>();
builder.Services.AddScoped<ITokenLedgerRepository, DynamoTokenLedgerRepository>();
builder.Services.AddScoped<ITutorPricingRepository, DynamoTutorPricingRepository>();
builder.Services.AddScoped<IBookingTokenService, BookingTokenService>();
builder.Services.AddScoped<ITokenBalanceService, TokenBalanceService>();
builder.Services.AddScoped<ITutorEarningsService, TutorEarningsService>();
builder.Services.AddScoped<ITutoringBookingWorkflowRepository, TutoringBookingWorkflowRepository>();
builder.Services.AddScoped<IUserProfileLookupRepository, UserProfileLookupRepository>();
builder.Services.AddScoped<IBookingWorkflowEmailService, BookingWorkflowEmailService>();
builder.Services.AddScoped<IBookingWorkflowCalendarService, BookingWorkflowCalendarService>();
builder.Services.AddScoped<ITutoringRequestWorkflowService, TutoringRequestWorkflowService>();

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        var frontendBaseUrl = builder.Configuration["FrontendApp:BaseUrl"];
        if (string.IsNullOrWhiteSpace(frontendBaseUrl))
        {
            frontendBaseUrl = builder.Configuration["Frontend:BaseUrl"];
        }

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
