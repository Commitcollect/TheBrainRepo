"use client";

import Link from "next/link";
import { signInWithEmail } from "@/lib/auth";

export default function LoginPage() {
  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="auth-brand">
          <span className="brand-mark">T</span>
          <span>Tutoring</span>
        </Link>

        <h1>Sign in</h1>
        <p>Continue through Cognito to access your account.</p>

        <button className="primary-button" onClick={() => signInWithEmail()}>
          Continue
        </button>

        <Link href="/" className="auth-link">
          Back home
        </Link>
      </div>
    </div>
  );
}
