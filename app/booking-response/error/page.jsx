import Link from "next/link";

export default function BookingResponseErrorPage({ searchParams }) {
  const reason = searchParams?.reason;

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">Tutor response</p>
        <h1>Link could not be used</h1>
        <p>
          {reason === "expired_or_invalid"
            ? "This response link is expired, invalid, or has already been used."
            : "We could not process this tutoring response link."}
        </p>
        <Link className="primary-button" href="/tutor/profile">
          Back to dashboard
        </Link>
      </section>
    </main>
  );
}
