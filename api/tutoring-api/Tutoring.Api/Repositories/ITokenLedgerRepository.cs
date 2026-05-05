using TutoringApi.Domain;

namespace TutoringApi.Repositories;

public interface ITokenLedgerRepository
{
    Task<StudentTokenSummary> GetStudentSummaryAsync(string studentId, CancellationToken cancellationToken);
    Task<IReadOnlyList<TokenLedgerEntry>> GetStudentLedgerAsync(string studentId, int limit, CancellationToken cancellationToken);
    Task<(TokenLedgerEntry Entry, StudentTokenSummary Summary)> AdminCreditAsync(string studentId, int tokenAmount, string description, string createdByUserId, CancellationToken cancellationToken);
    Task<IReadOnlyList<TutorEarningsLedgerEntry>> GetTutorEarningsLedgerAsync(string tutorId, int limit, CancellationToken cancellationToken);
    Task<TutorEarningsSummary> GetTutorEarningsSummaryAsync(string tutorId, CancellationToken cancellationToken);
}
