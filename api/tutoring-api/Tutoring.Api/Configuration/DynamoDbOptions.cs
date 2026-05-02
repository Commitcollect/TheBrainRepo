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
}
