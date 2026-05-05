using TutoringApi.Domain;

namespace TutoringApi.Repositories;

public interface ITutorPricingRepository
{
    Task<TutorSubjectPricing> UpsertAsync(TutorSubjectPricing pricing, CancellationToken cancellationToken);
    Task<TutorSubjectPricing?> GetAsync(string tutorId, string subjectId, string yearLevel, string sessionType, int durationMinutes, CancellationToken cancellationToken);
    Task<IReadOnlyList<TutorSubjectPricing>> ListAsync(string tutorId, bool includeInactive, CancellationToken cancellationToken);
}
