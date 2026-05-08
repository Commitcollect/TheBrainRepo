"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

export default function BookingResponseSuccessPage() {
  const searchParams = useSearchParams();
  const status = searchParams.get("status");
  const confirmed = status === "confirmed";

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">Tutor response</p>
        <h1>{confirmed ? "Session confirmed" : "Request declined"}</h1>
        <p>
          {confirmed
            ? "The student and tutor have been notified. Calendar and Meet details will be included when available."
            : "The student has been asked to choose another tutoring time."}
        </p>
        <Link className="primary-button" href={confirmed ? "/tutor/profile" : "/profile"}>
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}
