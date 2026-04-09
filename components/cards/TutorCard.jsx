"use client";
import Link from "next/link";

const BADGE_COLORS = {
  "Top Rated": { bg: "#FEF9C3", text: "#854D0E", border: "#FDE047" },
  "PhD":        { bg: "#EDE9FE", text: "#5B21B6", border: "#A78BFA" },
  "New":        { bg: "#DCFCE7", text: "#166534", border: "#86EFAC" },
  "Native Speaker": { bg: "#E0F2FE", text: "#075985", border: "#7DD3FC" },
};

export default function TutorCard({ tutor, serviceSlug, subjectSlug, level = "SL" }) {
  const { slug, name, photo, badge, rating, reviews, bio, subjects, speciality, hourlyTokens } = tutor;
  const badgeStyle = badge ? BADGE_COLORS[badge] ?? BADGE_COLORS["New"] : null;
  const href = `/${serviceSlug}/${subjectSlug}/${slug}?level=${level}`;

  return (
    <article className="tutor-card">
      <div className="card-top">
        <img src={photo} alt={name} className="tutor-photo" />
        <div className="tutor-meta">
          <div className="name-row">
            <h3 className="tutor-name">{name}</h3>
            {badge && (
              <span
                className="badge"
                style={{ background: badgeStyle.bg, color: badgeStyle.text, borderColor: badgeStyle.border }}
              >
                {badge}
              </span>
            )}
          </div>
          <p className="speciality">{speciality}</p>
          <div className="rating-row">
            <span className="stars">{"★".repeat(Math.round(rating))}</span>
            <span className="rating-num">{rating.toFixed(1)}</span>
            <span className="reviews">({reviews} reviews)</span>
          </div>
        </div>
      </div>

      <p className="tutor-bio">{bio}</p>

      <div className="subjects-list">
        {subjects.slice(0, 3).map((s) => (
          <span key={s} className="subject-tag">{s}</span>
        ))}
      </div>

      <div className="card-footer">
        <div className="rate">
          <span className="rate-amount">🪙 {hourlyTokens}</span>
          <span className="rate-unit">tokens/hr</span>
        </div>
        <Link href={href} className="cta-btn">
          Book Tutor
        </Link>
      </div>

      <style jsx>{`
        .tutor-card {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 1.5rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
          transition: transform 0.2s, box-shadow 0.2s;
        }
        .tutor-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 16px 40px rgba(0,0,0,0.12);
        }
        .card-top {
          display: flex;
          gap: 1rem;
          align-items: flex-start;
        }
        .tutor-photo {
          width: 64px;
          height: 64px;
          border-radius: 50%;
          object-fit: cover;
          flex-shrink: 0;
          border: 2px solid var(--border);
        }
        .tutor-meta {
          flex: 1;
          min-width: 0;
        }
        .name-row {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
          margin-bottom: 0.15rem;
        }
        .tutor-name {
          font-family: var(--font-display);
          font-size: 1.05rem;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0;
          letter-spacing: -0.02em;
        }
        .badge {
          font-size: 0.65rem;
          font-weight: 700;
          padding: 0.15rem 0.5rem;
          border-radius: 999px;
          border: 1px solid;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          white-space: nowrap;
        }
        .speciality {
          font-size: 0.78rem;
          color: var(--accent);
          font-weight: 600;
          margin: 0 0 0.35rem;
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }
        .rating-row {
          display: flex;
          align-items: center;
          gap: 0.3rem;
        }
        .stars {
          color: #FBBF24;
          font-size: 0.75rem;
          letter-spacing: 0.05em;
        }
        .rating-num {
          font-size: 0.82rem;
          font-weight: 700;
          color: var(--text-primary);
        }
        .reviews {
          font-size: 0.75rem;
          color: var(--text-secondary);
        }
        .tutor-bio {
          font-size: 0.875rem;
          color: var(--text-secondary);
          line-height: 1.6;
          margin: 0;
          display: -webkit-box;
          -webkit-line-clamp: 3;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .subjects-list {
          display: flex;
          flex-wrap: wrap;
          gap: 0.4rem;
        }
        .subject-tag {
          font-size: 0.72rem;
          font-weight: 600;
          padding: 0.2rem 0.65rem;
          background: var(--tag-bg);
          color: var(--text-secondary);
          border-radius: 999px;
          border: 1px solid var(--border);
          letter-spacing: 0.03em;
        }
        .card-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding-top: 0.75rem;
          border-top: 1px solid var(--border);
          margin-top: auto;
        }
        .rate {
          display: flex;
          align-items: baseline;
          gap: 0.15rem;
        }
        .rate-amount {
          font-family: var(--font-display);
          font-size: 1.3rem;
          font-weight: 800;
          color: var(--text-primary);
          letter-spacing: -0.03em;
        }
        .rate-unit {
          font-size: 0.8rem;
          color: var(--text-secondary);
        }
        .cta-btn {
          display: inline-flex;
          align-items: center;
          padding: 0.6rem 1.2rem;
          background: var(--accent);
          color: #fff;
          font-size: 0.85rem;
          font-weight: 700;
          border-radius: 999px;
          text-decoration: none;
          letter-spacing: 0.02em;
          transition: opacity 0.15s, transform 0.15s;
        }
        .cta-btn:hover {
          opacity: 0.85;
          transform: scale(1.03);
        }
      `}</style>
    </article>
  );
}
