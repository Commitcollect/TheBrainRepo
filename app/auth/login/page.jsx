"use client";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  confirmSignUpCode,
  resendConfirmationCode,
  signInWithEmail,
  signInWithGoogle,
} from "@/lib/auth";

function getSafeNext(next) {
  return next && next.startsWith("/") ? next : "/dashboard";
}

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = useMemo(() => getSafeNext(searchParams.get("next")), [searchParams]);
  const justConfirmed = searchParams.get("confirmed") === "1";
  const routeError = searchParams.get("error");

  const [email, setEmail] = useState(searchParams.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [confirmCode, setConfirmCode] = useState("");
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  const routeMessage =
    routeError === "oauth_not_configured"
      ? "Google sign-in is not configured yet. Please use email and password."
      : "";

  async function handleEmailLogin(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setResendMessage("");

    const { data, error } = await signInWithEmail(email, password);

    if (error?.code === "UserNotConfirmedException") {
      setShowConfirmation(true);
      setLoading(false);
      return;
    }

    if (error) {
      setError(error.message || "Incorrect email or password.");
      setLoading(false);
      return;
    }

    if (data?.nextStep?.signInStep === "CONFIRM_SIGN_UP") {
      setShowConfirmation(true);
      setLoading(false);
      return;
    }

    if (data?.isSignedIn) {
      router.push(nextPath);
      router.refresh();
      return;
    }

    setError("Sign-in could not be completed. Please try again.");
    setLoading(false);
  }

  async function handleConfirm(e) {
    e.preventDefault();
    setConfirmLoading(true);
    setError("");

    const { error } = await confirmSignUpCode(email, confirmCode);
    if (error) {
      setError(error.message);
      setConfirmLoading(false);
      return;
    }

    const { data, error: signInError } = await signInWithEmail(email, password);
    if (signInError || !data?.isSignedIn) {
      router.push(
        `/auth/login?confirmed=1&email=${encodeURIComponent(email)}&next=${encodeURIComponent(
          nextPath
        )}`
      );
      return;
    }

    router.push(nextPath);
    router.refresh();
  }

  async function handleResend() {
    setResendLoading(true);
    setResendMessage("");
    setError("");

    const { error } = await resendConfirmationCode(email);
    setResendLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    setResendMessage("A new confirmation code has been sent to your email.");
  }

  async function handleGoogleLogin() {
    setGoogleLoading(true);
    setError("");

    const { error } = await signInWithGoogle();
    if (error) {
      setError(error.message);
      setGoogleLoading(false);
    }
  }

  if (showConfirmation) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <div className="success-icon">✉️</div>
          <h2 className="auth-title">Confirm your email</h2>
          <p className="auth-sub">
            Enter the 6-digit code sent to <strong>{email}</strong> to finish signing in.
          </p>

          {error && <div className="auth-error">{error}</div>}
          {resendMessage && <div className="auth-success">{resendMessage}</div>}

          <form onSubmit={handleConfirm} className="auth-form">
            <div className="field">
              <label className="field-label">Confirmation Code</label>
              <input
                type="text"
                inputMode="numeric"
                className="field-input code-input"
                placeholder="123456"
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                maxLength={6}
                required
                autoFocus
              />
            </div>
            <button type="submit" className="submit-btn" disabled={confirmLoading}>
              {confirmLoading ? "Confirming..." : "Confirm & Sign In"}
            </button>
          </form>

          <button className="resend-btn" onClick={handleResend} disabled={resendLoading}>
            {resendLoading ? "Sending..." : "Resend code"}
          </button>

          <p className="auth-switch">
            <button
              className="back-btn"
              onClick={() => {
                setShowConfirmation(false);
                setError("");
                setConfirmCode("");
              }}
            >
              ← Back to sign in
            </button>
          </p>
        </div>

        <style jsx>{`
          .auth-page { min-height:100vh;display:flex;align-items:center;justify-content:center;padding:2rem;background:var(--bg); }
          .auth-card { background:var(--card-bg);border:1px solid var(--border);border-radius:20px;padding:2.5rem;width:100%;max-width:420px; }
          .success-icon { font-size:2.5rem;margin-bottom:1rem;text-align:center; }
          .auth-title { font-family:var(--font-display);font-size:1.5rem;font-weight:700;color:var(--text-primary);margin:0 0 0.5rem;letter-spacing:-.02em;text-align:center; }
          .auth-sub { font-size:0.9rem;color:var(--text-secondary);line-height:1.6;margin:0 0 1.5rem;text-align:center; }
          .auth-error { background:#FEF2F2;border:1px solid #FECACA;color:#DC2626;font-size:0.85rem;padding:0.75rem 1rem;border-radius:10px;margin-bottom:1rem; }
          .auth-success { background:#F0FDF4;border:1px solid #BBF7D0;color:#15803D;font-size:0.85rem;padding:0.75rem 1rem;border-radius:10px;margin-bottom:1rem; }
          .auth-form { display:flex;flex-direction:column;gap:1rem;margin-bottom:1rem; }
          .field { display:flex;flex-direction:column;gap:0.4rem; }
          .field-label { font-size:0.82rem;font-weight:600;color:var(--text-primary);letter-spacing:0.02em; }
          .field-input { padding:0.7rem 0.9rem;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:0.9rem;color:var(--text-primary);outline:none;font-family:inherit;transition:border-color 0.15s; }
          .field-input:focus { border-color:#1B4FD8; }
          .code-input { font-size:1.4rem;letter-spacing:0.3em;text-align:center;font-weight:700; }
          .submit-btn { width:100%;padding:0.8rem;background:#1B4FD8;color:white;border:none;border-radius:10px;font-size:0.95rem;font-weight:700;cursor:pointer;font-family:inherit;transition:opacity 0.15s; }
          .submit-btn:hover { opacity:0.88; }
          .submit-btn:disabled { opacity:0.5;cursor:not-allowed; }
          .resend-btn { width:100%;padding:0.6rem;background:none;border:1px solid var(--border);border-radius:10px;font-size:0.85rem;font-weight:600;color:var(--text-secondary);cursor:pointer;font-family:inherit;transition:border-color 0.15s;margin-bottom:1rem; }
          .resend-btn:hover { border-color:var(--text-secondary); }
          .resend-btn:disabled { opacity:0.5;cursor:not-allowed; }
          .auth-switch { text-align:center;margin:0; }
          .back-btn { background:none;border:none;color:#1B4FD8;font-size:0.875rem;font-weight:600;cursor:pointer;font-family:inherit;padding:0; }
          .back-btn:hover { opacity:0.85; }
        `}</style>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div className="logo-mark">LB</div>
          <span className="logo-text">LearnBridge</span>
        </div>

        <h1 className="auth-title">Welcome back</h1>
        <p className="auth-sub">Sign in to your account</p>

        {justConfirmed && !error && !routeMessage && (
          <div className="auth-success">Account confirmed. You can sign in now.</div>
        )}
        {!error && routeMessage && <div className="auth-success">{routeMessage}</div>}
        {error && <div className="auth-error">{error}</div>}

        <button className="google-btn" onClick={handleGoogleLogin} disabled={googleLoading}>
          <svg width="18" height="18" viewBox="0 0 18 18">
            <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
            <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z"/>
            <path fill="#FBBC05" d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z"/>
            <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
          </svg>
          {googleLoading ? "Redirecting..." : "Continue with Google"}
        </button>

        <div className="divider"><span>or</span></div>

        <form onSubmit={handleEmailLogin} className="auth-form">
          <div className="field">
            <label className="field-label">Email</label>
            <input
              type="email"
              className="field-input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field-label">Password</label>
            <input
              type="password"
              className="field-input"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="auth-switch">
          Don&apos;t have an account? <Link href="/auth/signup" className="auth-link">Sign up</Link>
        </p>
      </div>

      <style jsx>{`
        .auth-page { min-height:100vh;display:flex;align-items:center;justify-content:center;padding:2rem;background:var(--bg); }
        .auth-card { background:var(--card-bg);border:1px solid var(--border);border-radius:20px;padding:2.5rem;width:100%;max-width:420px; }
        .auth-logo { display:flex;align-items:center;gap:8px;margin-bottom:2rem; }
        .logo-mark { width:32px;height:32px;background:#1B4FD8;color:white;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700; }
        .logo-text { font-family:var(--font-display);font-size:1.1rem;font-weight:700;color:var(--text-primary); }
        .auth-title { font-family:var(--font-display);font-size:1.7rem;font-weight:700;color:var(--text-primary);letter-spacing:-0.03em;margin:0 0 0.25rem; }
        .auth-sub { font-size:0.9rem;color:var(--text-secondary);margin:0 0 1.75rem; }
        .auth-error { background:#FEF2F2;border:1px solid #FECACA;color:#DC2626;font-size:0.85rem;padding:0.75rem 1rem;border-radius:10px;margin-bottom:1.25rem; }
        .auth-success { background:#F0FDF4;border:1px solid #BBF7D0;color:#15803D;font-size:0.85rem;padding:0.75rem 1rem;border-radius:10px;margin-bottom:1.25rem; }
        .google-btn { width:100%;display:flex;align-items:center;justify-content:center;gap:10px;padding:0.75rem;background:var(--card-bg);border:1px solid var(--border);border-radius:10px;font-size:0.9rem;font-weight:600;color:var(--text-primary);cursor:pointer;transition:background 0.15s;font-family:inherit; }
        .google-btn:hover { background:var(--tag-bg); }
        .google-btn:disabled { opacity:0.6;cursor:not-allowed; }
        .divider { display:flex;align-items:center;gap:0.75rem;margin:1.25rem 0;color:var(--muted);font-size:0.8rem; }
        .divider::before, .divider::after { content:"";flex:1;height:1px;background:var(--border); }
        .auth-form { display:flex;flex-direction:column;gap:1rem; }
        .field { display:flex;flex-direction:column;gap:0.4rem; }
        .field-label { font-size:0.82rem;font-weight:600;color:var(--text-primary);letter-spacing:0.02em; }
        .field-input { padding:0.7rem 0.9rem;background:var(--bg);border:1px solid var(--border);border-radius:10px;font-size:0.9rem;color:var(--text-primary);outline:none;font-family:inherit;transition:border-color 0.15s; }
        .field-input:focus { border-color:#1B4FD8; }
        .submit-btn { width:100%;padding:0.8rem;background:#1B4FD8;color:white;border:none;border-radius:10px;font-size:0.95rem;font-weight:700;cursor:pointer;font-family:inherit;transition:opacity 0.15s;margin-top:0.25rem; }
        .submit-btn:hover { opacity:0.88; }
        .submit-btn:disabled { opacity:0.5;cursor:not-allowed; }
        .auth-switch { text-align:center;font-size:0.85rem;color:var(--text-secondary);margin:1.25rem 0 0; }
        .auth-link { color:#1B4FD8;font-weight:600;text-decoration:none; }
        .auth-link:hover { opacity:0.85; }
      `}</style>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginPageContent />
    </Suspense>
  );
}
