namespace TutoringApi.Configuration;

public sealed class DynamoDbOptions
{
    public const string SectionName = "DynamoDb";

    public string TableName { get; init; } = string.Empty;
    public string IdentityTableName { get; init; } = string.Empty;
    public string? StudentsTableName { get; init; }
    public string? TutorsTableName { get; init; }
    public string? CatalogueTableName { get; init; }
    public string? SchedulingTableName { get; init; }
    public string? ComplianceTableName { get; init; }
    public string? FinanceTableName { get; init; }
    public string? WalletTableName { get; init; }
    public string? TokenLedgerTableName { get; init; }
    public string? TutorPricingTableName { get; init; }
    public string? TutorEarningsLedgerTableName { get; init; }
    public string? BookingsTableName { get; init; }
    public string? EmailAuditTableName { get; init; }

    public string ResolvedBookingsTableName => !string.IsNullOrWhiteSpace(BookingsTableName)
        ? BookingsTableName
        : SchedulingTableName ?? string.Empty;

    public string ResolvedTutorEarningsLedgerTableName => !string.IsNullOrWhiteSpace(TutorEarningsLedgerTableName)
        ? TutorEarningsLedgerTableName
        : TokenLedgerTableName ?? string.Empty;

    public string ResolvedEmailAuditTableName => !string.IsNullOrWhiteSpace(EmailAuditTableName)
        ? EmailAuditTableName
        : ResolvedBookingsTableName;
}
