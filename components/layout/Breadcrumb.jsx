"use client";
import Link from "next/link";

export default function Breadcrumb({ crumbs }) {
  // crumbs: [{ label, href }]  — last item has no href (current page)
  return (
    <nav aria-label="Breadcrumb" className="breadcrumb-nav">
      <ol>
        {crumbs.map((crumb, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <li key={i}>
              {!isLast ? (
                <>
                  <Link href={crumb.href} className="crumb-link">
                    {crumb.label}
                  </Link>
                  <span className="crumb-sep" aria-hidden="true">/</span>
                </>
              ) : (
                <span className="crumb-current" aria-current="page">
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>

      <style jsx>{`
        .breadcrumb-nav {
          padding: 0.5rem 0 1.5rem;
        }
        ol {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 0.25rem;
          list-style: none;
          margin: 0;
          padding: 0;
        }
        li {
          display: flex;
          align-items: center;
          gap: 0.25rem;
        }
        .crumb-link {
          font-size: 0.8rem;
          font-weight: 500;
          color: var(--accent);
          text-decoration: none;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          transition: opacity 0.15s;
        }
        .crumb-link:hover {
          opacity: 0.7;
        }
        .crumb-sep {
          font-size: 0.75rem;
          color: var(--muted);
          margin: 0 0.1rem;
        }
        .crumb-current {
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--text-primary);
          letter-spacing: 0.04em;
          text-transform: uppercase;
        }
      `}</style>
    </nav>
  );
}
