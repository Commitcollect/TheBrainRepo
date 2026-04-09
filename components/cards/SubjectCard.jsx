"use client";

export default function SubjectCard({ subject, onSelect, accentColor = "#1B4FD8" }) {
  return (
    <button className="subject-card" onClick={() => onSelect(subject)}>
      <span className="subject-icon">{subject.icon}</span>
      <div className="subject-body">
        <span className="subject-title">{subject.title}</span>
        <span className="subject-full">{subject.fullTitle}</span>
      </div>
      <span className="subject-arrow">→</span>

      <style jsx>{`
        .subject-card {
          display: flex;
          align-items: center;
          gap: 1rem;
          padding: 1.1rem 1.4rem;
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 12px;
          cursor: pointer;
          transition: transform 0.18s, box-shadow 0.18s, border-color 0.18s;
          width: 100%;
          text-align: left;
          font-family: inherit;
        }
        .subject-card:hover {
          transform: translateX(4px);
          box-shadow: 0 6px 20px ${accentColor}18;
          border-color: ${accentColor}44;
        }
        .subject-icon {
          font-size: 1.4rem;
          width: 2.5rem;
          height: 2.5rem;
          display: flex;
          align-items: center;
          justify-content: center;
          background: ${accentColor}15;
          border-radius: 8px;
          flex-shrink: 0;
        }
        .subject-body {
          flex: 1;
          display: flex;
          flex-direction: column;
          gap: 0.15rem;
        }
        .subject-title {
          font-family: var(--font-display);
          font-size: 1rem;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.01em;
        }
        .subject-full {
          font-size: 0.75rem;
          color: var(--text-secondary);
        }
        .subject-arrow {
          color: ${accentColor};
          font-size: 1rem;
          font-weight: 700;
          transition: transform 0.18s;
        }
        .subject-card:hover .subject-arrow {
          transform: translateX(3px);
        }
      `}</style>
    </button>
  );
}
