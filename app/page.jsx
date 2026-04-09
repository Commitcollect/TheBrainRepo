"use client";
import ServiceCard from "@/components/cards/ServiceCard";
import { services } from "@/lib/data";

export default function ServicesPage() {
  return (
    <div className="animate-in">
      <section className="hero">
        <div className="hero-eyebrow">IB Specialist Tutoring</div>
        <h1 className="hero-title">
          Expert IB Tutors,<br />
          <em>Real Results</em>
        </h1>
        <p className="hero-sub">
          Choose from 1-on-1 sessions, group classes, IA feedback, and self-study
          resources — all created by high-scoring IB graduates.
        </p>
      </section>

      <div className="stats-strip">
        {[
          { value: "5", label: "Expert Tutors" },
          { value: "IB", label: "Specialists" },
          { value: "SL + HL", label: "All Levels" },
          { value: "4.8★", label: "Avg Rating" },
        ].map(({ value, label }) => (
          <div key={label} className="stat-item">
            <span className="stat-value">{value}</span>
            <span className="stat-label">{label}</span>
          </div>
        ))}
      </div>

      <section className="services-section">
        <h2 className="section-heading">Tutoring</h2>
        <div className="grid-2 stagger">
          {services.filter(s => s.type === "tutor").map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      </section>

      <section className="services-section">
        <h2 className="section-heading">Self-Study Resources</h2>
        <div className="grid-2 stagger">
          {services.filter(s => s.type === "resource").map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      </section>

      <style jsx>{`
        .hero {
          padding: 3rem 0 2.5rem;
          max-width: 600px;
        }
        .hero-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          font-size: 0.82rem;
          font-weight: 700;
          color: var(--accent);
          text-transform: uppercase;
          letter-spacing: 0.1em;
          margin-bottom: 1rem;
          background: var(--accent-glow);
          padding: 0.3rem 0.8rem;
          border-radius: 999px;
          border: 1px solid rgba(27,79,216,0.18);
        }
        .hero-title {
          font-family: var(--font-display);
          font-size: clamp(2.4rem, 6vw, 4rem);
          font-weight: 700;
          line-height: 1.1;
          letter-spacing: -0.04em;
          color: var(--text-primary);
          margin: 0 0 1rem;
        }
        .hero-title em {
          font-style: italic;
          color: var(--accent);
        }
        .hero-sub {
          font-size: 1.05rem;
          color: var(--text-secondary);
          line-height: 1.65;
          margin: 0;
        }
        .stats-strip {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
          gap: 0.75rem;
          padding: 1.75rem 0 2.5rem;
          border-top: 1px solid var(--border);
          border-bottom: 1px solid var(--border);
          margin-bottom: 3rem;
        }
        .stat-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.2rem;
          padding: 0.75rem;
        }
        .stat-value {
          font-family: var(--font-display);
          font-size: 1.6rem;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.04em;
        }
        .stat-label {
          font-size: 0.75rem;
          color: var(--muted);
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.07em;
          text-align: center;
        }
        .services-section {
          margin-bottom: 2.5rem;
        }
        .section-heading {
          font-family: var(--font-display);
          font-size: 1.4rem;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.03em;
          margin: 0 0 1.25rem;
        }
      `}</style>
    </div>
  );
}
