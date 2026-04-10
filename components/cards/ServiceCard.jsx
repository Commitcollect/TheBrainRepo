"use client";
import Link from "next/link";

export default function ServiceCard({ service }) {
  const { slug, title, tagline, icon, color, description } = service;

  return (
    <Link href={`/${slug}`} className="service-card">
      <div className="card-inner">
        <div className="card-icon" style={{ background: color + "1a", color }}>
          {icon}
        </div>
        <div className="card-body">
          <h3 className="card-title">{title}</h3>
          <p className="card-tagline">{tagline}</p>
          <p className="card-desc">{description}</p>
        </div>
        <div className="card-footer">
          <span className="card-cta" style={{ color }}>View service</span>
          <div className="card-arrow" style={{ color }}>
            →
          </div>
        </div>
      </div>

      <style jsx>{`
        .service-card {
          display: block;
          text-decoration: none;
          background: linear-gradient(180deg, #ffffff 0%, ${color}0f 100%);
          border: 2px solid ${color}55;
          border-radius: 18px;
          padding: 1.5rem;
          box-shadow:
            0 14px 32px rgba(15, 23, 42, 0.10),
            0 4px 14px ${color}26;
          transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s, background 0.2s;
          cursor: pointer;
          position: relative;
          overflow: hidden;
        }
        .service-card::before {
          content: "";
          position: absolute;
          inset: 0;
          background: linear-gradient(135deg, ${color}08 0%, transparent 60%);
          opacity: 0;
          transition: opacity 0.3s;
        }
        .service-card:hover::before { opacity: 1; }
        .service-card:hover {
          transform: translateY(-4px) scale(1.01);
          box-shadow:
            0 20px 38px rgba(15, 23, 42, 0.16),
            0 10px 22px ${color}3a;
          border-color: ${color}99;
          background: linear-gradient(180deg, #ffffff 0%, ${color}1a 100%);
        }
        .card-inner {
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          height: 100%;
          position: relative;
        }
        .card-icon {
          width: 2.8rem;
          height: 2.8rem;
          border-radius: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.4rem;
        }
        .card-body {
          flex: 1;
        }
        .card-title {
          font-family: var(--font-display);
          font-size: 1.15rem;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0 0 0.2rem;
          letter-spacing: -0.02em;
        }
        .card-tagline {
          font-size: 0.78rem;
          font-weight: 600;
          color: ${color};
          text-transform: uppercase;
          letter-spacing: 0.08em;
          margin: 0 0 0.6rem;
        }
        .card-desc {
          font-size: 0.875rem;
          color: var(--text-secondary);
          line-height: 1.55;
          margin: 0;
        }
        .card-footer {
          margin-top: 0.6rem;
          padding-top: 0.8rem;
          border-top: 1px solid ${color}40;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
        }
        .card-cta {
          font-size: 0.82rem;
          font-weight: 700;
          letter-spacing: 0.03em;
          text-transform: uppercase;
        }
        .card-arrow {
          font-size: 1.2rem;
          font-weight: 700;
          transition: transform 0.2s, background 0.2s;
          width: 2rem;
          height: 2rem;
          border-radius: 10px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: ${color}24;
        }
        .service-card:hover .card-arrow {
          transform: translateX(4px);
          background: ${color}36;
        }
      `}</style>
    </Link>
  );
}
