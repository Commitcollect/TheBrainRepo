"use client";

import Link from "next/link";
import { signUpWithEmail } from "@/lib/auth";

export default function SignupPage() {
  return (
    <div className="auth-page">
      <div className="auth-panel">
        <Link href="/" className="auth-brand">
          <span className="brand-mark">T</span>
          <span>Tutoring</span>
        </Link>

        <h1>Create an account</h1>
        <p>Cognito handles signup and sign-in for the new site.</p>

        <button className="primary-button" onClick={() => signUpWithEmail()}>
          Sign up / Sign in
        </button>

        <Link href="/" className="auth-link">
          Back home
        </Link>
      </div>
    </div>
  );
}
