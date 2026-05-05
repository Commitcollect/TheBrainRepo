namespace TutoringApi.Repositories;

public static class TokensRepositoryKeys
{
    public static string StudentPk(string studentId) => $"STUDENT#{studentId}";
    public static string TutorPk(string tutorId) => $"TUTOR#{tutorId}";
    public static string SummarySk() => "TOKEN_SUMMARY";
    public static string TokenLedgerSk(DateTimeOffset createdAtUtc, string ledgerEntryId) => $"TOKEN_LEDGER#{createdAtUtc:O}#{ledgerEntryId}";
    public static string EarningsLedgerSk(DateTimeOffset createdAtUtc, string earningEntryId) => $"EARNINGS_LEDGER#{createdAtUtc:O}#{earningEntryId}";
    public static string PricingSk(string subjectId, string yearLevel, string sessionType, int durationMinutes) =>
        $"PRICING#SUBJECT#{subjectId}#YEAR#{yearLevel}#TYPE#{sessionType}#DURATION#{durationMinutes}";
}
