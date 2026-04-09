"use client";
import { useState, useEffect } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import Breadcrumb from "@/components/layout/Breadcrumb";
import { getServiceBySlug, getSubjectBySlug } from "@/lib/data";
import { getUser, getProfile, spendTokens } from "@/lib/auth";

const WHAT_YOU_GET = {
  "past-paper-videos": {
    SL: ["Full walkthroughs of all available SL past papers", "Step-by-step exam technique breakdowns", "Examiner mark scheme explained for every question", "Downloadable timestamps for quick navigation"],
    HL: ["Everything in SL, plus all HL past paper walkthroughs", "HL-only question deep dives", "Extended response and proof question strategies", "Comparison of common HL vs SL question styles"],
  },
  "content-videos": {
    SL: ["Video lesson for every SL syllabus topic", "Worked examples for each concept", "Quick recap videos for revision week", "Searchable by topic and subtopic"],
    HL: ["Everything in SL, plus all HL extension topics", "HL-specific worked examples", "Connecting SL concepts to HL extensions", "HL option topic coverage"],
  },
  "notes-and-sheets": {
    SL: ["One-page summary for every SL topic", "Formula sheets and key definitions", "Exam technique checklists", "Printable PDF format"],
    HL: ["Everything in SL, plus full HL topic notes", "HL formula extensions and derivations", "Comparison tables for SL vs HL scope", "Combined revision pack PDF"],
  },
};

export default function ResourcePurchasePage() {
  const { serviceSlug, subjectSlug } = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const level = searchParams.get("level") ?? "SL";

  const service = getServiceBySlug(serviceSlug);
  const subject = getSubjectBySlug(subjectSlug);

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [purchasing, setPurchasing] = useState(false);
  const [purchased, setPurchased] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const u = await getUser();
      setUser(u);
      if (u) {
        const { data } = await getProfile(u.id);
        setProfile(data);
      }
    }
    load();
  }, []);

  if (!service || !subject) return null;

  const pricing = service.pricing?.[level];
  const tokenCost = pricing?.tokens ?? 0;
  const balance = profile?.token_balance ?? 0;
  const hasEnough = balance >= tokenCost;
  const whatYouGet = WHAT_YOU_GET[serviceSlug]?.[level] ?? [];
  const levelColor = level === "HL" ? "#7C3AED" : "#1B4FD8";

  const crumbs = [
    { label: "Services", href: "/" },
    { label: service.title, href: `/${serviceSlug}` },
    { label: subject.title, href: `/${serviceSlug}` },
    { label: `${level} Purchase` },
  ];

  async function handlePurchase() {
    if (!user) {
      router.push(`/auth/login?next=/${serviceSlug}/${subjectSlug}/purchase?level=${level}`);
      return;
    }
    if (!hasEnough) {
      router.push("/wallet");
      return;
    }
    setPurchasing(true);
    setError("");
    const { error: spendError } = await spendTokens(user.id, tokenCost, null);
    if (spendError) {
      setError(spendError.message || "Purchase failed. Please try again.");
      setPurchasing(false);
    } else {
      setProfile((p) => ({ ...p, token_balance: balance - tokenCost }));
      setPurchased(true);
      setPurchasing(false);
    }
  }

  if (purchased) {
    return (
      <div className="animate-in">
        <div className="success-page">
          <div className="success-icon">🎉</div>
          <h1 className="success-title">You're all set!</h1>
          <p className="success-sub">
            You now have full access to <strong>{subject.title} {level}</strong> {service.title.toLowerCase()}.
            Your resources will be available in your dashboard.
          </p>
          <div className="success-actions">
            <Link href="/dashboard" className="primary-btn">Go to Dashboard</Link>
            <Link href="/" className="secondary-btn">Browse More</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-in">
      <Breadcrumb crumbs={crumbs} />

      <div className="purchase-layout">
        {/* Left — details */}
        <div className="purchase-left">
          {/* Header */}
          <div className="resource-header">
            <div className="resource-icon" style={{ background: service.color + "15" }}>
              {service.icon}
            </div>
            <div>
              <div className="resource-label" style={{ color: service.color }}>
                {service.title}
              </div>
              <h1 className="resource-title">
                {subject.fullTitle}
              </h1>
              <div className="level-badge" style={{ background: levelColor, color: "white" }}>
                {level === "HL" ? "Higher Level" : "Standard Level"}
              </div>
            </div>
          </div>

          {/* What you get */}
          <div className="what-section">
            <h2 className="what-title">What's included</h2>
            <ul className="what-list">
              {whatYouGet.map((item, i) => (
                <li key={i} className="what-item">
                  <span className="check" style={{ color: service.color }}>✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Level note */}
          <div className="level-note" style={{ borderColor: levelColor + "30", background: levelColor + "08" }}>
            <span style={{ color: levelColor, fontWeight: 700 }}>{level} access</span>
            {level === "HL"
              ? " includes all SL content plus HL extensions — one purchase covers everything."
              : " covers the full Standard Level syllabus for this subject."}
            <Link href={`/${serviceSlug}`} className="change-link" style={{ color: levelColor }}>
              Change level
            </Link>
          </div>
        </div>

        {/* Right — purchase box */}
        <div className="purchase-right">
          <div className="purchase-box">
            <div className="price-row">
              <div>
                <div className="price-label">Total cost</div>
                <div className="price-amount">
                  <span className="coin">🪙</span>
                  <span className="price-num" style={{ color: service.color }}>{tokenCost}</span>
                  <span className="price-unit">tokens</span>
                </div>
                <div className="price-aud">≈ A${tokenCost}.00</div>
              </div>
              <div className="price-icon" style={{ background: service.color + "12" }}>
                {service.icon}
              </div>
            </div>

            {/* Balance display */}
            {user && (
              <div className="balance-row">
                <span className="balance-label">Your balance</span>
                <span className="balance-val" style={{ color: hasEnough ? "#059669" : "#DC2626" }}>
                  🪙 {balance} tokens
                </span>
              </div>
            )}

            {error && <div className="error-msg">{error}</div>}

            {!user ? (
              <>
                <button className="purchase-btn" style={{ background: service.color }} onClick={handlePurchase}>
                  Sign in to Purchase
                </button>
                <p className="purchase-note">You need an account to buy resources.</p>
              </>
            ) : !hasEnough ? (
              <>
                <div className="insufficient">
                  You need {tokenCost - balance} more token{tokenCost - balance !== 1 ? "s" : ""} to purchase this.
                </div>
                <Link href="/wallet" className="purchase-btn" style={{ background: service.color, textAlign: "center", textDecoration: "none", display: "block" }}>
                  Top Up Tokens →
                </Link>
              </>
            ) : (
              <>
                <button
                  className="purchase-btn"
                  style={{ background: service.color }}
                  onClick={handlePurchase}
                  disabled={purchasing}
                >
                  {purchasing ? "Processing..." : `Buy for 🪙 ${tokenCost} tokens`}
                </button>
                <p className="purchase-note">
                  {tokenCost} tokens will be deducted from your balance. Instant access after purchase.
                </p>
              </>
            )}

            <div className="guarantees">
              <span className="g">🔒 Secure purchase</span>
              <span className="g">♾️ Lifetime access</span>
              <span className="g">📱 Access anywhere</span>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .purchase-layout {
          display: grid;
          grid-template-columns: 1fr 320px;
          gap: 2rem;
          align-items: start;
          padding: 1.5rem 0;
        }
        @media (max-width: 780px) {
          .purchase-layout { grid-template-columns: 1fr; }
          .purchase-right { order: -1; }
        }

        .purchase-left { display: flex; flex-direction: column; gap: 1.5rem; }

        .resource-header {
          display: flex;
          gap: 1.25rem;
          align-items: flex-start;
        }
        .resource-icon {
          width: 56px;
          height: 56px;
          border-radius: 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.6rem;
          flex-shrink: 0;
        }
        .resource-label {
          font-size: 0.75rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          margin-bottom: 0.3rem;
        }
        .resource-title {
          font-family: var(--font-display);
          font-size: 1.8rem;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.03em;
          margin: 0 0 0.6rem;
          line-height: 1.15;
        }
        .level-badge {
          display: inline-flex;
          padding: 0.25rem 0.75rem;
          border-radius: 999px;
          font-size: 0.75rem;
          font-weight: 700;
          letter-spacing: 0.04em;
        }

        .what-section {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 1.5rem;
        }
        .what-title {
          font-family: var(--font-display);
          font-size: 1.05rem;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0 0 1rem;
          letter-spacing: -0.02em;
        }
        .what-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 0.65rem;
        }
        .what-item {
          display: flex;
          align-items: flex-start;
          gap: 0.6rem;
          font-size: 0.875rem;
          color: var(--text-secondary);
          line-height: 1.5;
        }
        .check {
          font-size: 0.9rem;
          font-weight: 700;
          flex-shrink: 0;
          margin-top: 1px;
        }

        .level-note {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-wrap: wrap;
          padding: 0.75rem 1rem;
          border: 1px solid;
          border-radius: 10px;
          font-size: 0.85rem;
          color: var(--text-secondary);
          line-height: 1.5;
        }
        .change-link {
          margin-left: auto;
          font-size: 0.78rem;
          font-weight: 600;
          text-decoration: underline;
          text-underline-offset: 2px;
          white-space: nowrap;
        }

        /* Purchase box */
        .purchase-box {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 18px;
          padding: 1.75rem;
          display: flex;
          flex-direction: column;
          gap: 1rem;
          position: sticky;
          top: 5rem;
        }
        .price-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .price-label {
          font-size: 0.75rem;
          font-weight: 700;
          color: var(--muted);
          text-transform: uppercase;
          letter-spacing: 0.08em;
          margin-bottom: 0.3rem;
        }
        .price-amount {
          display: flex;
          align-items: baseline;
          gap: 0.3rem;
        }
        .coin { font-size: 1.4rem; }
        .price-num {
          font-family: var(--font-display);
          font-size: 2.4rem;
          font-weight: 800;
          letter-spacing: -0.05em;
          line-height: 1;
        }
        .price-unit {
          font-size: 0.875rem;
          color: var(--text-secondary);
        }
        .price-aud {
          font-size: 0.78rem;
          color: var(--muted);
          margin-top: 0.2rem;
        }
        .price-icon {
          width: 52px;
          height: 52px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.5rem;
        }

        .balance-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.6rem 0.85rem;
          background: var(--tag-bg);
          border-radius: 8px;
        }
        .balance-label { font-size: 0.8rem; color: var(--text-secondary); font-weight: 500; }
        .balance-val { font-size: 0.85rem; font-weight: 700; }

        .insufficient {
          font-size: 0.82rem;
          color: #DC2626;
          background: #FEF2F2;
          border: 1px solid #FECACA;
          padding: 0.65rem 0.85rem;
          border-radius: 8px;
          text-align: center;
        }
        .error-msg {
          font-size: 0.82rem;
          color: #DC2626;
          background: #FEF2F2;
          border: 1px solid #FECACA;
          padding: 0.65rem 0.85rem;
          border-radius: 8px;
        }

        .purchase-btn {
          width: 100%;
          padding: 0.9rem;
          color: white;
          border: none;
          border-radius: 12px;
          font-size: 0.95rem;
          font-weight: 700;
          cursor: pointer;
          font-family: inherit;
          transition: opacity 0.15s, transform 0.15s;
          letter-spacing: 0.01em;
        }
        .purchase-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .purchase-btn:not(:disabled):hover { opacity: 0.88; transform: translateY(-1px); }

        .purchase-note {
          font-size: 0.75rem;
          color: var(--muted);
          text-align: center;
          margin: 0;
          line-height: 1.5;
        }

        .guarantees {
          display: flex;
          flex-direction: column;
          gap: 0.3rem;
          padding-top: 0.5rem;
          border-top: 1px solid var(--border);
        }
        .g { font-size: 0.76rem; color: var(--muted); font-weight: 500; }

        /* Success page */
        .success-page {
          text-align: center;
          padding: 4rem 2rem;
          max-width: 480px;
          margin: 0 auto;
        }
        .success-icon { font-size: 3rem; margin-bottom: 1rem; }
        .success-title {
          font-family: var(--font-display);
          font-size: 2rem;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.03em;
          margin: 0 0 0.75rem;
        }
        .success-sub {
          font-size: 0.95rem;
          color: var(--text-secondary);
          line-height: 1.65;
          margin: 0 0 2rem;
        }
        .success-actions { display: flex; gap: 0.75rem; justify-content: center; flex-wrap: wrap; }
        .primary-btn {
          padding: 0.75rem 1.5rem;
          background: #1B4FD8;
          color: white;
          border-radius: 10px;
          text-decoration: none;
          font-size: 0.9rem;
          font-weight: 700;
          transition: opacity 0.15s;
        }
        .primary-btn:hover { opacity: 0.85; }
        .secondary-btn {
          padding: 0.75rem 1.5rem;
          background: none;
          border: 1px solid var(--border);
          border-radius: 10px;
          text-decoration: none;
          font-size: 0.9rem;
          font-weight: 600;
          color: var(--text-secondary);
          transition: border-color 0.15s;
        }
        .secondary-btn:hover { border-color: var(--text-secondary); }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-in { animation: fadeUp 0.35s ease; }
      `}</style>
    </div>
  );
}
