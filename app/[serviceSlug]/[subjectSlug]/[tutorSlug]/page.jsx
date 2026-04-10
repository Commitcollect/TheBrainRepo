"use client";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import Breadcrumb from "@/components/layout/Breadcrumb";
import TimeSlotPicker from "@/components/cards/TimeSlotPicker";
import {
  getServiceBySlug,
  getSubjectBySlug,
  getTutorBySlug,
  getTutorSubjectsForLevel,
} from "@/lib/data";

const BADGE_COLORS = {
  "Top Rated":      { bg: "#FEF9C3", text: "#854D0E", border: "#FDE047" },
  "PhD":            { bg: "#EDE9FE", text: "#5B21B6", border: "#A78BFA" },
  "New":            { bg: "#DCFCE7", text: "#166534", border: "#86EFAC" },
  "Native Speaker": { bg: "#E0F2FE", text: "#075985", border: "#7DD3FC" },
  "IA Specialist":  { bg: "#DCFCE7", text: "#166534", border: "#86EFAC" },
};

export default function TutorProfilePage() {
  const { serviceSlug, subjectSlug, tutorSlug } = useParams();
  const searchParams = useSearchParams();
  const level = searchParams.get("level") ?? "SL";
  const levelColor = level === "HL" ? "#7C3AED" : "#1B4FD8";

  const service = getServiceBySlug(serviceSlug);
  const subject = getSubjectBySlug(subjectSlug);
  const tutor   = getTutorBySlug(tutorSlug);

  if (!service || !subject || !tutor) {
    return (
      <div style={{ padding: "3rem 0", textAlign: "center", color: "var(--text-secondary)" }}>
        Tutor not found.
      </div>
    );
  }

  const crumbs = [
    { label: "Services",      href: "/" },
    { label: service.title,   href: `/${serviceSlug}` },
    { label: subject.title,   href: `/${serviceSlug}/${subjectSlug}?level=${level}` },
    { label: tutor.name },
  ];

  const badgeStyle = tutor.badge ? BADGE_COLORS[tutor.badge] ?? BADGE_COLORS["New"] : null;
  const subjectsForLevel = getTutorSubjectsForLevel(tutor, level);

  return (
    <div className="animate-in">
      <Breadcrumb crumbs={crumbs} />

      <div className="level-banner" style={{ background: levelColor + "10", borderColor: levelColor + "30" }}>
        <span className="level-dot" style={{ background: levelColor }}>{level}</span>
        <span className="level-text" style={{ color: levelColor }}>
          {subject.fullTitle} — {level === "HL" ? "Higher Level" : "Standard Level"}
        </span>
        <a href={`/${serviceSlug}/${subjectSlug}`} className="level-change" style={{ color: levelColor }}>
          Change level
        </a>
      </div>

      <div className="profile-layout">
        {/* Left column */}
        <div className="profile-left">
          {/* Identity card */}
          <div className="identity-card">
            <div className="identity-top">
              <img src={tutor.photo} alt={tutor.name} className="profile-photo" />
              <div>
                <div className="name-row">
                  <h1 className="tutor-name">{tutor.name}</h1>
                  {tutor.badge && (
                    <span
                      className="profile-badge"
                      style={{
                        background: badgeStyle.bg,
                        color: badgeStyle.text,
                        borderColor: badgeStyle.border,
                      }}
                    >
                      {tutor.badge}
                    </span>
                  )}
                </div>
                <p className="speciality">{tutor.speciality}</p>
                <div className="rating-row">
                  <span className="stars">{"★".repeat(Math.round(tutor.rating))}</span>
                  <span className="rating-num">{tutor.rating.toFixed(1)}</span>
                  <span className="reviews">({tutor.reviews} reviews)</span>
                </div>
              </div>
            </div>
            <p className="tutor-bio">{tutor.bio}</p>
          </div>

          {/* Subjects */}
          <div className="info-section">
            <h2 className="info-title">Subjects Taught</h2>
              <div className="subjects-list">
              {subjectsForLevel.map((s) => (
                <span key={s} className="subject-tag">{s}</span>
              ))}
            </div>
          </div>

          {/* Rate */}
          <div className="info-section rate-section">
            <div>
              <span className="rate-label">Hourly Rate</span>
              <div className="rate-display">
                <span className="rate-amount">🪙 {tutor.hourlyTokens}</span>
                <span className="rate-unit">tokens/hr</span>
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--muted)", marginTop: "0.2rem" }}>≈ A${tutor.hourlyTokens}/hr</div>
            </div>
            <div className="guarantees">
              {["Free first 10 min", "Money-back guarantee", "Flexible scheduling"].map((g) => (
                <span key={g} className="guarantee-item">✓ {g}</span>
              ))}
            </div>
          </div>
        </div>

        {/* Right column — booking */}
        <div className="profile-right">
          <TimeSlotPicker
            availability={tutor.availability}
            tutorName={tutor.name}
            onBook={async ({ date, time }) => {
              const response = await fetch("/api/bookings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  tutorSlug: tutor.slug,
                  subjectSlug: subject.slug,
                  level,
                  date,
                  time,
                  tokensSpent: tutor.hourlyTokens,
                }),
              });
              const payload = await response.json().catch(() => ({}));
              if (!response.ok || !payload?.ok) {
                return { ok: false, error: payload?.error ?? "Booking failed." };
              }
              return { ok: true, bookingId: payload.bookingId };
            }}
          />

          <div className="trust-row">
            {["Secure booking", "Instant confirmation", "Cancel anytime"].map((t) => (
              <span key={t} className="trust-item">🔒 {t}</span>
            ))}
          </div>
        </div>
      </div>

      <style jsx>{`
        .level-banner {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.65rem 1rem;
          border: 1px solid;
          border-radius: 10px;
          margin-bottom: 1.5rem;
          flex-wrap: wrap;
        }
        .level-dot {
          color: white;
          font-size: 0.7rem;
          font-weight: 800;
          padding: 0.2rem 0.6rem;
          border-radius: 999px;
          letter-spacing: 0.05em;
        }
        .level-text {
          font-size: 0.85rem;
          font-weight: 600;
          flex: 1;
        }
        .level-change {
          font-size: 0.78rem;
          font-weight: 600;
          text-decoration: none;
          cursor: pointer;
        }
        .profile-layout {
          grid-template-columns: 1fr 360px;
          gap: 2rem;
          align-items: start;
        }
        @media (max-width: 860px) {
          .profile-layout {
            grid-template-columns: 1fr;
          }
        }

        .profile-left {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .identity-card {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 1.75rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
        }
        .identity-top {
          display: flex;
          gap: 1.25rem;
          align-items: flex-start;
        }
        .profile-photo {
          width: 88px;
          height: 88px;
          border-radius: 50%;
          object-fit: cover;
          border: 3px solid var(--border);
          flex-shrink: 0;
        }
        .name-row {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          flex-wrap: wrap;
          margin-bottom: 0.2rem;
        }
        .tutor-name {
          font-family: var(--font-display);
          font-size: 1.6rem;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0;
          letter-spacing: -0.03em;
        }
        .profile-badge {
          font-size: 0.68rem;
          font-weight: 700;
          padding: 0.2rem 0.6rem;
          border-radius: 999px;
          border: 1px solid;
          text-transform: uppercase;
          letter-spacing: 0.06em;
        }
        .speciality {
          font-size: 0.8rem;
          color: var(--accent);
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.07em;
          margin: 0 0 0.4rem;
        }
        .rating-row {
          display: flex;
          align-items: center;
          gap: 0.35rem;
        }
        .stars  { color: #FBBF24; font-size: 0.85rem; }
        .rating-num { font-size: 0.9rem; font-weight: 700; color: var(--text-primary); }
        .reviews { font-size: 0.8rem; color: var(--text-secondary); }
        .tutor-bio {
          font-size: 0.95rem;
          color: var(--text-secondary);
          line-height: 1.7;
          margin: 0;
        }

        .info-section {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 1.25rem 1.5rem;
        }
        .info-title {
          font-family: var(--font-display);
          font-size: 1rem;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0 0 0.85rem;
          letter-spacing: -0.02em;
        }
        .subjects-list {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .subject-tag {
          font-size: 0.8rem;
          font-weight: 600;
          padding: 0.3rem 0.8rem;
          background: var(--tag-bg);
          color: var(--text-secondary);
          border-radius: 999px;
          border: 1px solid var(--border);
        }

        .rate-section {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 1rem;
        }
        .rate-label {
          font-size: 0.75rem;
          font-weight: 700;
          color: var(--muted);
          text-transform: uppercase;
          letter-spacing: 0.08em;
          display: block;
          margin-bottom: 0.15rem;
        }
        .rate-display { display: flex; align-items: baseline; gap: 0.1rem; }
        .rate-amount {
          font-family: var(--font-display);
          font-size: 2rem;
          font-weight: 800;
          color: var(--text-primary);
          letter-spacing: -0.05em;
        }
        .rate-unit { font-size: 0.9rem; color: var(--text-secondary); }
        .guarantees {
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
        }
        .guarantee-item {
          font-size: 0.8rem;
          color: var(--text-secondary);
          font-weight: 500;
        }

        /* Right */
        .profile-right {
          display: flex;
          flex-direction: column;
          gap: 1rem;
          position: sticky;
          top: 5rem;
        }
        .trust-row {
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
          padding: 0 0.25rem;
        }
        .trust-item {
          font-size: 0.76rem;
          color: var(--muted);
          font-weight: 500;
        }
      `}</style>
    </div>
  );
}
