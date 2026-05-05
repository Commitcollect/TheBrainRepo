using TutoringApi.Contracts.Tokens;
using TutoringApi.Domain;
using TutoringApi.Repositories;

namespace TutoringApi.Services.Tokens;

public interface ITokenBalanceService
{
    Task<StudentTokenSummary> GetSummaryAsync(string studentId, CancellationToken cancellationToken);
}

public sealed class TokenBalanceService : ITokenBalanceService
{
    private readonly ITokenLedgerRepository _repository;

    public TokenBalanceService(ITokenLedgerRepository repository)
    {
        _repository = repository;
    }

    public Task<StudentTokenSummary> GetSummaryAsync(string studentId, CancellationToken cancellationToken) =>
        _repository.GetStudentSummaryAsync(studentId, cancellationToken);
}

public interface ITutorEarningsService
{
    Task<TutorEarningsSummary> GetSummaryAsync(string tutorId, CancellationToken cancellationToken);
    Task<IReadOnlyList<TutorEarningsLedgerEntry>> GetLedgerAsync(string tutorId, int limit, CancellationToken cancellationToken);
}

public sealed class TutorEarningsService : ITutorEarningsService
{
    private readonly ITokenLedgerRepository _repository;

    public TutorEarningsService(ITokenLedgerRepository repository)
    {
        _repository = repository;
    }

    public Task<TutorEarningsSummary> GetSummaryAsync(string tutorId, CancellationToken cancellationToken) =>
        _repository.GetTutorEarningsSummaryAsync(tutorId, cancellationToken);

    public Task<IReadOnlyList<TutorEarningsLedgerEntry>> GetLedgerAsync(string tutorId, int limit, CancellationToken cancellationToken) =>
        _repository.GetTutorEarningsLedgerAsync(tutorId, limit, cancellationToken);
}

public static class TokenValidation
{
    public static TutorSubjectPricing BuildPricing(string tutorId, UpsertTutorPricingRequest request, TutorSubjectPricing? existing = null)
    {
        if (string.IsNullOrWhiteSpace(tutorId)) throw new ArgumentException("tutorId is required.");
        if (string.IsNullOrWhiteSpace(request.SubjectId)) throw new ArgumentException("subjectId is required.");
        if (string.IsNullOrWhiteSpace(request.SubjectName)) throw new ArgumentException("subjectName is required.");
        if (string.IsNullOrWhiteSpace(request.YearLevel)) throw new ArgumentException("yearLevel is required.");
        if (string.IsNullOrWhiteSpace(request.SessionType)) throw new ArgumentException("sessionType is required.");
        if (request.DurationMinutes <= 0) throw new ArgumentException("durationMinutes must be greater than 0.");
        if (request.StudentTokenPrice <= 0) throw new ArgumentException("studentTokenPrice must be greater than 0.");
        if (request.TutorPayoutTokens < 0 || request.PlatformFeeTokens < 0) throw new ArgumentException("Pricing values must be non-negative.");
        if (request.StudentTokenPrice != request.TutorPayoutTokens + request.PlatformFeeTokens)
        {
            throw new ArgumentException("studentTokenPrice must equal tutorPayoutTokens + platformFeeTokens.");
        }

        var now = DateTimeOffset.UtcNow;
        return new TutorSubjectPricing(
            existing?.PricingId ?? Guid.NewGuid().ToString("N"),
            tutorId.Trim(),
            request.SubjectId.Trim(),
            request.SubjectName.Trim(),
            request.YearLevel.Trim().ToUpperInvariant(),
            request.SessionType.Trim().ToUpperInvariant(),
            request.DurationMinutes,
            request.StudentTokenPrice,
            request.TutorPayoutTokens,
            request.PlatformFeeTokens,
            request.IsActive,
            existing?.CreatedAtUtc ?? now,
            now);
    }
}
