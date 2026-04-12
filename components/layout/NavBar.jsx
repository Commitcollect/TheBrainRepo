"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { getProfile, getUser, signOut } from "@/lib/auth";

export default function NavBar() {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const nextUser = await getUser();
      if (cancelled) {
        return;
      }

      setUser(nextUser);

      if (nextUser?.id) {
        const { data } = await getProfile(nextUser.id);
        if (!cancelled) {
          setProfile(data);
        }
      } else {
        setProfile(null);
      }

      if (!cancelled) {
        setLoaded(true);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  async function handleSignOut() {
    await signOut();
    setUser(null);
    setProfile(null);
    router.push("/");
    router.refresh();
  }

  const balance = profile?.token_balance ?? 0;

  return (
    <nav className="site-nav">
      <div className="nav-inner">
        <Link href="/" className="nav-logo">
          <div className="logo-mark">LB</div>
          <span className="logo-text">LearnBridge</span>
        </Link>

        <div className="nav-right">
          {loaded && user ? (
            <>
              <Link href="/wallet" className="token-badge">
                🪙 {balance} tokens
              </Link>
              <Link href="/dashboard" className="nav-link">Dashboard</Link>
              <button className="nav-signout" onClick={handleSignOut}>Sign Out</button>
            </>
          ) : (
            <>
              <Link href="/auth/login" className="nav-link">Sign In</Link>
              <Link href="/auth/signup" className="nav-cta">Get Started</Link>
            </>
          )}
        </div>
      </div>

      <style jsx>{`
        .site-nav {
          position: sticky;
          top: 0;
          z-index: 50;
          background: rgba(250, 250, 248, 0.88);
          backdrop-filter: blur(12px);
          border-bottom: 1px solid var(--border);
        }
        .nav-inner {
          max-width: var(--max-width);
          margin: 0 auto;
          padding: 0.9rem var(--page-px);
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1.5rem;
        }
        .nav-logo {
          display: flex;
          align-items: center;
          gap: 0.6rem;
          text-decoration: none;
        }
        .logo-mark {
          width: 2rem;
          height: 2rem;
          background: #1B4FD8;
          color: white;
          border-radius: 7px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.75rem;
          font-weight: 700;
          letter-spacing: 0.05em;
        }
        .logo-text {
          font-family: var(--font-display);
          font-size: 1.1rem;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.02em;
        }
        .nav-right {
          display: flex;
          align-items: center;
          gap: 1rem;
        }
        .nav-link {
          font-size: 0.875rem;
          font-weight: 600;
          color: var(--text-secondary);
          text-decoration: none;
          transition: color 0.15s;
        }
        .nav-link:hover { color: var(--text-primary); }
        .nav-cta {
          display: inline-flex;
          align-items: center;
          padding: 0.5rem 1.1rem;
          background: var(--text-primary);
          color: var(--bg);
          font-size: 0.85rem;
          font-weight: 700;
          border-radius: 999px;
          text-decoration: none;
          transition: opacity 0.15s;
        }
        .nav-cta:hover { opacity: 0.8; }
        .token-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          padding: 0.35rem 0.85rem;
          background: rgba(27,79,216,0.08);
          border: 1px solid rgba(27,79,216,0.2);
          border-radius: 999px;
          font-size: 0.82rem;
          font-weight: 700;
          color: #1B4FD8;
          text-decoration: none;
          transition: background 0.15s;
        }
        .token-badge:hover { background: rgba(27,79,216,0.14); }
        .nav-signout {
          font-size: 0.875rem;
          font-weight: 600;
          color: var(--text-secondary);
          background: none;
          border: none;
          cursor: pointer;
          font-family: inherit;
          transition: color 0.15s;
          padding: 0;
        }
        .nav-signout:hover { color: var(--text-primary); }
      `}</style>
    </nav>
  );
}
