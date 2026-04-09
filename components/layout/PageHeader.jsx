export default function PageHeader({ icon, title, tagline, accentColor }) {
  return (
    <header className="page-header">
      {icon && (
        <div className="header-icon" style={{ background: accentColor + "22", borderColor: accentColor + "44" }}>
          <span>{icon}</span>
        </div>
      )}
      <h1 className="header-title">{title}</h1>
      {tagline && <p className="header-tagline">{tagline}</p>}

      <style jsx>{`
        .page-header {
          padding: 2rem 0 2.5rem;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }
        .header-icon {
          width: 3.5rem;
          height: 3.5rem;
          border-radius: 14px;
          border: 1px solid;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.6rem;
          margin-bottom: 0.25rem;
        }
        .header-title {
          font-family: var(--font-display);
          font-size: clamp(2rem, 5vw, 3.2rem);
          font-weight: 700;
          color: var(--text-primary);
          line-height: 1.1;
          letter-spacing: -0.03em;
          margin: 0;
        }
        .header-tagline {
          font-size: 1.05rem;
          color: var(--text-secondary);
          margin: 0;
          max-width: 540px;
          line-height: 1.6;
        }
      `}</style>
    </header>
  );
}
