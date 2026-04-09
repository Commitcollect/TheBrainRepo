"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getUser, getProfile, depositTokens, getTransactions } from "@/lib/auth";

const PACKAGES = [
  { tokens: 5,  price: 5,  label: "Starter",  badge: null },
  { tokens: 10, price: 10, label: "Standard",  badge: "Popular" },
  { tokens: 25, price: 25, label: "Value",     badge: "Best Value" },
  { tokens: 50, price: 50, label: "Power",     badge: null },
];

export default function WalletPage() {
  const router = useRouter();
  const [user, setUser]               = useState(null);
  const [profile, setProfile]         = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [selected, setSelected]       = useState(null);
  const [loading, setLoading]         = useState(true);
  const [depositing, setDepositing]   = useState(false);
  const [success, setSuccess]         = useState(null);
  const [error, setError]             = useState("");

  // Manual top-up amount (admin mode)
  const [manualAmount, setManualAmount] = useState("");
  const [manualLoading, setManualLoading] = useState(false);

  useEffect(() => {
    async function load() {
      const u = await getUser();
      if (!u) { router.push("/auth/login"); return; }
      setUser(u);
      const { data: p } = await getProfile(u.id);
      setProfile(p);
      const { data: t } = await getTransactions(u.id);
      setTransactions(t);
      setLoading(false);
    }
    load();
  }, []);

  // Simulated Stripe purchase (replace with real Stripe integration later)
  async function handleStripeDeposit() {
    if (!selected) return;
    setDepositing(true);
    setError("");

    // TODO: Replace with real Stripe checkout
    // For now, simulate a successful payment after 1.5s
    await new Promise((r) => setTimeout(r, 1500));

    const { newBalance, error: depError } = await depositTokens(user.id, selected.tokens);
    if (depError) {
      setError("Payment failed. Please try again.");
    } else {
      setProfile((p) => ({ ...p, token_balance: newBalance }));
      setSuccess(selected);
      setSelected(null);
      const { data: t } = await getTransactions(user.id);
      setTransactions(t);
    }
    setDepositing(false);
  }

  async function handleManualDeposit() {
    const amount = parseInt(manualAmount, 10);
    if (!amount || amount < 1) { setError("Enter a valid amount."); return; }
    setManualLoading(true);
    setError("");
    const { newBalance, error: depError } = await depositTokens(user.id, amount);
    if (depError) {
      setError("Failed to add tokens.");
    } else {
      setProfile((p) => ({ ...p, token_balance: newBalance }));
      setSuccess({ tokens: amount, label: "Manual top-up" });
      setManualAmount("");
      const { data: t } = await getTransactions(user.id);
      setTransactions(t);
    }
    setManualLoading(false);
  }

  function formatDate(str) {
    return new Date(str).toLocaleDateString("en-US", {
      month: "short", day: "numeric", year: "numeric",
    });
  }

  if (loading) {
    return <div className="loading"><div className="spinner" /></div>;
  }

  const balance = profile?.token_balance ?? 0;

  return (
    <div className="wallet-page animate-in">
      <div className="wallet-header">
        <Link href="/dashboard" className="back-link">← Dashboard</Link>
        <h1 className="wallet-title">Token Wallet</h1>
        <p className="wallet-sub">Buy tokens to book tutoring sessions. 1 token = A$1 AUD.</p>
      </div>

      {/* Balance card */}
      <div className="balance-card">
        <div>
          <div className="balance-label">Current Balance</div>
          <div className="balance-amount">
            <span className="token-coin">🪙</span>
            {balance} tokens
          </div>
          <div className="balance-note">≈ ${balance} USD worth of sessions</div>
        </div>
        <div className="balance-icon">💳</div>
      </div>

      {success && (
        <div className="success-banner">
          ✅ {success.tokens} tokens added successfully! New balance: {balance} tokens.
          <button className="close-success" onClick={() => setSuccess(null)}>✕</button>
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}

      {/* Packages */}
      <section className="section">
        <h2 className="section-title">Buy Tokens via Stripe</h2>
        <p className="section-sub">Select a package and pay securely with your card.</p>
        <div className="packages-grid">
          {PACKAGES.map((pkg) => (
            <button
              key={pkg.tokens}
              className={`package-card ${selected?.tokens === pkg.tokens ? "selected" : ""}`}
              onClick={() => setSelected(pkg)}
            >
              {pkg.badge && <span className="pkg-badge">{pkg.badge}</span>}
              <div className="pkg-tokens">
                <span className="token-coin-sm">🪙</span>
                {pkg.tokens}
              </div>
              <div className="pkg-label">{pkg.label}</div>
              <div className="pkg-price">${pkg.price}</div>
            </button>
          ))}
        </div>

        <button
          className="pay-btn"
          disabled={!selected || depositing}
          onClick={handleStripeDeposit}
        >
          {depositing
            ? "Processing..."
            : selected
            ? `Pay A$${selected.price} for ${selected.tokens} tokens`
            : "Select a package"}
        </button>
        <p className="stripe-note">🔒 Powered by Stripe — your card details are never stored on our servers.</p>
      </section>

      {/* Manual top-up */}
      <section className="section manual-section">
        <h2 className="section-title">Manual Top-up</h2>
        <p className="section-sub">For admin use — add any amount of tokens directly.</p>
        <div className="manual-row">
          <div className="manual-input-wrap">
            <span className="manual-prefix">🪙</span>
            <input
              type="number"
              className="manual-input"
              placeholder="Enter amount"
              value={manualAmount}
              onChange={(e) => setManualAmount(e.target.value)}
              min="1"
            />
          </div>
          <button
            className="manual-btn"
            onClick={handleManualDeposit}
            disabled={manualLoading || !manualAmount}
          >
            {manualLoading ? "Adding..." : "Add Tokens"}
          </button>
        </div>
      </section>

      {/* Transaction history */}
      <section className="section">
        <h2 className="section-title">Transaction History</h2>
        {transactions.length === 0 ? (
          <div className="empty-tx">No transactions yet.</div>
        ) : (
          <div className="tx-list">
            {transactions.map((tx) => (
              <div key={tx.id} className="tx-row">
                <div className="tx-icon">{tx.type === "deposit" ? "🪙" : "📅"}</div>
                <div className="tx-info">
                  <span className="tx-desc">{tx.description}</span>
                  <span className="tx-date">{formatDate(tx.created_at)}</span>
                </div>
                <div className={`tx-amount ${tx.amount > 0 ? "positive" : "negative"}`}>
                  {tx.amount > 0 ? "+" : ""}{tx.amount} tokens
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <style jsx>{`
        .wallet-page { max-width: 680px; margin: 0 auto; padding: 2rem 0; }
        .loading { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
        .spinner { width: 32px; height: 32px; border: 3px solid var(--border); border-top-color: #1B4FD8; border-radius: 50%; animation: spin 0.7s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity:0;transform:translateY(12px); } to { opacity:1;transform:translateY(0); } }
        .animate-in { animation: fadeUp 0.35s ease; }

        .wallet-header { margin-bottom: 1.5rem; }
        .back-link { font-size: 0.82rem; color: #1B4FD8; font-weight: 600; text-decoration: none; display: inline-block; margin-bottom: 0.75rem; }
        .wallet-title { font-family: var(--font-display); font-size: 2rem; font-weight: 700; color: var(--text-primary); letter-spacing: -0.03em; margin: 0 0 0.3rem; }
        .wallet-sub { font-size: 0.9rem; color: var(--text-secondary); margin: 0; }

        .balance-card { background: linear-gradient(135deg, #1B4FD8, #3B5FE8); border-radius: 16px; padding: 1.75rem; margin-bottom: 1.5rem; display: flex; align-items: center; justify-content: space-between; }
        .balance-label { font-size: 0.75rem; font-weight: 700; color: rgba(255,255,255,0.7); text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 0.4rem; }
        .balance-amount { font-family: var(--font-display); font-size: 2.2rem; font-weight: 700; color: white; letter-spacing: -0.04em; display: flex; align-items: center; gap: 0.4rem; margin-bottom: 0.25rem; }
        .token-coin { font-size: 1.6rem; }
        .balance-note { font-size: 0.8rem; color: rgba(255,255,255,0.65); }
        .balance-icon { font-size: 2.5rem; opacity: 0.7; }

        .success-banner { background: #DCFCE7; border: 1px solid #86EFAC; color: #166534; font-size: 0.875rem; font-weight: 500; padding: 0.85rem 1rem; border-radius: 10px; margin-bottom: 1rem; display: flex; align-items: center; justify-content: space-between; }
        .close-success { background: none; border: none; cursor: pointer; color: #166534; font-size: 0.8rem; padding: 0.2rem; }
        .error-banner { background: #FEF2F2; border: 1px solid #FECACA; color: #DC2626; font-size: 0.875rem; padding: 0.85rem 1rem; border-radius: 10px; margin-bottom: 1rem; }

        .section { background: var(--card-bg); border: 1px solid var(--border); border-radius: 16px; padding: 1.5rem; margin-bottom: 1rem; }
        .section-title { font-family: var(--font-display); font-size: 1.1rem; font-weight: 700; color: var(--text-primary); letter-spacing: -0.02em; margin: 0 0 0.3rem; }
        .section-sub { font-size: 0.82rem; color: var(--text-secondary); margin: 0 0 1.25rem; }

        .packages-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0.75rem; margin-bottom: 1rem; }
        .package-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 0.3rem; padding: 1rem 0.5rem; background: var(--bg); border: 1.5px solid var(--border); border-radius: 12px; cursor: pointer; font-family: inherit; transition: all 0.15s; }
        .package-card:hover { border-color: #1B4FD8; }
        .package-card.selected { border-color: #1B4FD8; background: rgba(27,79,216,0.06); }
        .pkg-badge { position: absolute; top: -8px; left: 50%; transform: translateX(-50%); background: #1B4FD8; color: white; font-size: 0.62rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; white-space: nowrap; letter-spacing: 0.04em; }
        .pkg-tokens { font-family: var(--font-display); font-size: 1.6rem; font-weight: 700; color: var(--text-primary); letter-spacing: -0.04em; display: flex; align-items: center; gap: 4px; }
        .token-coin-sm { font-size: 1.1rem; }
        .pkg-label { font-size: 0.72rem; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.07em; }
        .pkg-price { font-size: 0.9rem; font-weight: 700; color: #1B4FD8; }

        .pay-btn { width: 100%; padding: 0.85rem; background: #1B4FD8; color: white; border: none; border-radius: 10px; font-size: 0.95rem; font-weight: 700; cursor: pointer; font-family: inherit; transition: opacity 0.15s; }
        .pay-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .pay-btn:not(:disabled):hover { opacity: 0.88; }
        .stripe-note { font-size: 0.75rem; color: var(--muted); text-align: center; margin: 0.6rem 0 0; }

        .manual-section { border-style: dashed; }
        .manual-row { display: flex; gap: 0.75rem; }
        .manual-input-wrap { flex: 1; position: relative; display: flex; align-items: center; }
        .manual-prefix { position: absolute; left: 0.85rem; font-size: 1rem; pointer-events: none; }
        .manual-input { width: 100%; padding: 0.7rem 0.9rem 0.7rem 2.4rem; background: var(--bg); border: 1px solid var(--border); border-radius: 10px; font-size: 0.9rem; color: var(--text-primary); outline: none; font-family: inherit; }
        .manual-input:focus { border-color: #1B4FD8; }
        .manual-btn { padding: 0.7rem 1.25rem; background: var(--text-primary); color: var(--bg); border: none; border-radius: 10px; font-size: 0.875rem; font-weight: 700; cursor: pointer; font-family: inherit; white-space: nowrap; transition: opacity 0.15s; }
        .manual-btn:disabled { opacity: 0.4; cursor: not-allowed; }
        .manual-btn:not(:disabled):hover { opacity: 0.8; }

        .empty-tx { font-size: 0.875rem; color: var(--muted); text-align: center; padding: 1rem 0; }
        .tx-list { display: flex; flex-direction: column; }
        .tx-row { display: flex; align-items: center; gap: 0.85rem; padding: 0.85rem 0; border-bottom: 1px solid var(--border); }
        .tx-row:last-child { border-bottom: none; }
        .tx-icon { font-size: 1.2rem; width: 2rem; text-align: center; }
        .tx-info { flex: 1; }
        .tx-desc { display: block; font-size: 0.875rem; font-weight: 500; color: var(--text-primary); }
        .tx-date { display: block; font-size: 0.75rem; color: var(--muted); margin-top: 1px; }
        .tx-amount { font-size: 0.9rem; font-weight: 700; }
        .tx-amount.positive { color: #059669; }
        .tx-amount.negative { color: #DC2626; }

        @media (max-width: 500px) {
          .packages-grid { grid-template-columns: repeat(2, 1fr); }
        }
      `}</style>
    </div>
  );
}
