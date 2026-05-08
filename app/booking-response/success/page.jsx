import Link from "next/link";

export default function BookingResponseSuccessPage({ searchParams }) {
  const status = searchParams?.status;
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
