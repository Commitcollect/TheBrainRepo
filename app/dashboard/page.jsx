"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getUser, getProfile, getBookings, signOut } from "@/lib/auth";
import { subjects, tutors } from "@/lib/data";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const u = await getUser();
      if (!u) { router.push("/auth/login"); return; }
      setUser(u);
      const { data: p } = await getProfile(u.id);
      setProfile(p);
      const { data: b } = await getBookings(u.id);
      setBookings(b);
      setLoading(false);
    }
    load();
  }, []);

  async function handleSignOut() {
    await signOut();
    router.push("/");
    router.refresh();
  }

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  // Cognito returns { username, userId, signInDetails }; name comes from profile once wired
  const firstName = (profile?.full_name || user?.username || "there").split(" ")[0];
  const tokenBalance = profile?.token_balance ?? 0;
  const userSubjects = profile?.subjects ?? [];

  return (
    <div className="dashboard animate-in">
      {/* Header */}
      <div className="dash-header">
        <div>
          <h1 className="dash-title">hi guys, {firstName} 👋</h1>
          <p className="dash-sub">Here&apos;s your learning overview</p>
        </div>
        <div className="header-actions">
          <Link href="/" className="browse-btn">Browse Tutors</Link>
          <button className="signout-btn" onClick={handleSignOut}>Sign Out</button>
        </div>
      </div>

      {/* Stats row */}
      <div className="stats-row">
        <div className="stat-card token-card">
          <div className="stat-label">Token Balance</div>
          <div className="stat-value token-value">
            <span className="token-icon">🪙</span>
            {tokenBalance}
          </div>
          <div className="stat-note">1 token = A$1 AUD</div>
          <Link href="/wallet" className="deposit-btn">Deposit Tokens →</Link>
        </div>

        <div className="stat-card">
          <div className="stat-label">Sessions Booked</div>
          <div className="stat-value">{bookings.length}</div>
          <div className="stat-note">Total all time</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Subjects</div>
          <div className="stat-value">{userSubjects.length}</div>
          <div className="stat-note">In your profile</div>
        </div>
      </div>

      {/* My Subjects */}
      <section className="section">
        <div className="section-header">
          <h2 className="section-title">My Subjects</h2>
          <Link href="/onboarding" className="edit-link">Edit</Link>
        </div>
        {userSubjects.length === 0 ? (
          <div className="empty-box">
            <p>No subjects added yet.</p>
            <Link href="/onboarding" className="deposit-btn">Set up subjects →</Link>
          </div>
        ) : (
          <div className="subjects-grid">
            {userSubjects.map(({ subjectId, level }) => {
              const sub = subjects.find((s) => s.id === subjectId);
              if (!sub) return null;
              const lc = level === "HL" ? "#7C3AED" : "#1B4FD8";
              return (
                <Link
                  key={subjectId}
                  href={`/one-on-one/${subjectId}?level=${level}`}
                  className="subject-chip"
                >
                  <span className="chip-icon">{sub.icon}</span>
                  <span className="chip-name">{sub.title}</span>
                  <span className="chip-level" style={{ background: lc }}>{level}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Bookings */}
      <section className="section">
        <h2 className="section-title">Recent Bookings</h2>
        {bookings.length === 0 ? (
          <div className="empty-box">
            <p>No bookings yet. Find a tutor to get started.</p>
            <Link href="/" className="deposit-btn">Browse tutors →</Link>
          </div>
        ) : (
          <div className="bookings-list">
            {bookings.slice(0, 5).map((b) => {
              const tutor = tutors.find((t) => t.id === b.tutor_id);
              const sub = subjects.find((s) => s.id === b.subject_id);
              return (
                <div key={b.id} className="booking-row">
                  <img
                    src={tutor?.photo || "https://i.pravatar.cc/300?img=1"}
                    alt={tutor?.name}
                    className="booking-photo"
                  />
                  <div className="booking-info">
                    <span className="booking-name">{tutor?.name ?? "Tutor"}</span>
                    <span className="booking-detail">
                      {sub?.title} {b.level} · {b.date} at {b.time}
                    </span>
                  </div>
                  <div className="booking-tokens">
                    <span className="token-spent">🪙 {b.tokens_spent}</span>
                    <span className={`booking-status ${b.status}`}>{b.status}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <style jsx>{`
        .dashboard { max-width: 800px; margin: 0 auto; padding: 2rem 0; }
        .loading { min-height: 60vh; display: flex; align-items: center; justify-content: center; }
        .spinner { width: 32px; height: 32px; border: 3px solid var(--border); border-top-color: #1B4FD8; border-radius: 50%; animation: spin 0.7s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeUp { from { opacity:0;transform:translateY(12px); } to { opacity:1;transform:translateY(0); } }
        .animate-in { animation: fadeUp 0.35s ease; }

        .dash-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 1rem; margin-bottom: 2rem; }
        .dash-title { font-family: var(--font-display); font-size: 2rem; font-weight: 700; color: var(--text-primary); letter-spacing: -0.03em; margin: 0 0 0.2rem; }
        .dash-sub { font-size: 0.9rem; color: var(--text-secondary); margin: 0; }
        .header-actions { display: flex; align-items: center; gap: 0.75rem; }
        .browse-btn { padding: 0.6rem 1.2rem; background: #1B4FD8; color: white; border-radius: 999px; text-decoration: none; font-size: 0.85rem; font-weight: 700; transition: opacity 0.15s; }
        .browse-btn:hover { opacity: 0.85; }
        .signout-btn { padding: 0.6rem 1.2rem; background: none; border: 1px solid var(--border); border-radius: 999px; font-size: 0.85rem; font-weight: 600; color: var(--text-secondary); cursor: pointer; font-family: inherit; transition: border-color 0.15s; }
        .signout-btn:hover { border-color: var(--text-secondary); }

        .stats-row { display: grid; grid-template-columns: 1.5fr 1fr 1fr; gap: 1rem; margin-bottom: 2rem; }
        .stat-card { background: var(--card-bg); border: 1px solid var(--border); border-radius: 16px; padding: 1.25rem 1.5rem; display: flex; flex-direction: column; gap: 0.3rem; }
        .token-card { border-color: rgba(27,79,216,0.25); background: rgba(27,79,216,0.03); }
        .stat-label { font-size: 0.75rem; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.08em; }
        .stat-value { font-family: var(--font-display); font-size: 2rem; font-weight: 700; color: var(--text-primary); letter-spacing: -0.04em; line-height: 1; }
        .token-value { display: flex; align-items: center; gap: 0.4rem; color: #1B4FD8; }
        .token-icon { font-size: 1.4rem; }
        .stat-note { font-size: 0.75rem; color: var(--muted); margin-top: 0.1rem; }
        .deposit-btn { display: inline-flex; align-items: center; padding: 0.45rem 0.9rem; background: #1B4FD8; color: white; border-radius: 999px; text-decoration: none; font-size: 0.78rem; font-weight: 700; margin-top: 0.5rem; transition: opacity 0.15s; width: fit-content; }
        .deposit-btn:hover { opacity: 0.85; }

        .section { margin-bottom: 2rem; }
        .section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem; }
        .section-title { font-family: var(--font-display); font-size: 1.15rem; font-weight: 700; color: var(--text-primary); letter-spacing: -0.02em; margin: 0 0 1rem; }
        .edit-link { font-size: 0.8rem; color: #1B4FD8; font-weight: 600; text-decoration: none; }
        .empty-box { background: var(--card-bg); border: 1px solid var(--border); border-radius: 12px; padding: 1.5rem; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 0.75rem; }
        .empty-box p { font-size: 0.9rem; color: var(--text-secondary); margin: 0; }

        .subjects-grid { display: flex; flex-wrap: wrap; gap: 0.6rem; }
        .subject-chip { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.5rem 0.9rem; background: var(--card-bg); border: 1px solid var(--border); border-radius: 999px; text-decoration: none; transition: border-color 0.15s; }
        .subject-chip:hover { border-color: #1B4FD8; }
        .chip-icon { font-size: 1rem; }
        .chip-name { font-size: 0.85rem; font-weight: 600; color: var(--text-primary); }
        .chip-level { font-size: 0.68rem; font-weight: 700; color: white; padding: 0.15rem 0.5rem; border-radius: 999px; letter-spacing: 0.05em; }

        .bookings-list { background: var(--card-bg); border: 1px solid var(--border); border-radius: 14px; overflow: hidden; }
        .booking-row { display: flex; align-items: center; gap: 1rem; padding: 1rem 1.25rem; border-bottom: 1px solid var(--border); }
        .booking-row:last-child { border-bottom: none; }
        .booking-photo { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; border: 1px solid var(--border); flex-shrink: 0; }
        .booking-info { flex: 1; min-width: 0; }
        .booking-name { display: block; font-size: 0.9rem; font-weight: 600; color: var(--text-primary); }
        .booking-detail { display: block; font-size: 0.78rem; color: var(--text-secondary); margin-top: 1px; }
        .booking-tokens { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
        .token-spent { font-size: 0.82rem; font-weight: 600; color: var(--text-primary); }
        .booking-status { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
        .booking-status.confirmed { color: #059669; }
        .booking-status.pending { color: #D97706; }

        @media (max-width: 600px) {
          .stats-row { grid-template-columns: 1fr 1fr; }
          .token-card { grid-column: span 2; }
        }
      `}</style>
    </div>
  );
}
