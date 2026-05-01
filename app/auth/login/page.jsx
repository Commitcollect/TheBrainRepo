"use client";

import Link from "next/link";
import { signInWithEmail } from "@/lib/auth";

export default function LoginPage() {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo-mark">LB</div>
          <span className="logo-text">LearnBridge</span>
        </div>

        <h1 className="auth-title">Sign in or create an account</h1>
        <p className="auth-sub">
          Continue through Cognito to access your tutoring dashboard.
        </p>

        <button className="submit-btn" onClick={() => signInWithEmail()}>
          Continue
        </button>

        <p className="auth-switch">
          <Link href="/" className="auth-link">Back to tutoring</Link>
        </p>
      </div>

      <style jsx>{`
        .auth-page { min-height:100vh;display:flex;align-items:center;justify-content:center;padding:2rem;background:var(--bg); }
        .auth-card { background:var(--card-bg);border:1px solid var(--border);border-radius:20px;padding:2.5rem;width:100%;max-width:420px; }
        .auth-logo { display:flex;align-items:center;gap:8px;margin-bottom:2rem; }
        .logo-mark { width:32px;height:32px;background:#1B4FD8;color:white;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700; }
        .logo-text { font-family:var(--font-display);font-size:1.1rem;font-weight:700;color:var(--text-primary); }
        .auth-title { font-family:var(--font-display);font-size:1.7rem;font-weight:700;color:var(--text-primary);letter-spacing:-0.03em;margin:0 0 0.5rem; }
        .auth-sub { font-size:0.95rem;color:var(--text-secondary);line-height:1.6;margin:0 0 1.75rem; }
        .submit-btn { width:100%;padding:0.85rem;background:#1B4FD8;color:white;border:none;border-radius:10px;font-size:0.95rem;font-weight:700;cursor:pointer;font-family:inherit;transition:opacity 0.15s; }
        .submit-btn:hover { opacity:0.88; }
        .auth-switch { text-align:center;font-size:0.85rem;color:var(--text-secondary);margin:1.25rem 0 0; }
        .auth-link { color:#1B4FD8;font-weight:600;text-decoration:none; }
        .auth-link:hover { opacity:0.85; }
      `}</style>
    </div>
  );
}
