"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getStudentProfile, getStudentTokenSummary } from "@/lib/api";
import { getUser, signInWithEmail, signOut } from "@/lib/auth";

export default function NavBar() {
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [tokenSummary, setTokenSummary] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadUser() {
      const isLoginReturn = new URLSearchParams(window.location.search).get("login") === "success";
      const maxAttempts = isLoginReturn ? 8 : 1;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const nextUser = await getUser();
        if (cancelled) {
          return;
        }

        if (nextUser || attempt === maxAttempts - 1) {
          if (nextUser) {
            const [, nextTokenSummary] = await Promise.all([
              getStudentProfile(),
              getStudentTokenSummary().catch(() => null),
            ]);
            setTokenSummary(nextTokenSummary);
          } else {
            setTokenSummary(null);
          }

          setUser(nextUser);
          setLoaded(true);
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    loadUser();
    window.addEventListener("tokens:updated", loadUser);

    return () => {
      cancelled = true;
      window.removeEventListener("tokens:updated", loadUser);
    };
  }, [pathname]);

  return (
    <nav className="site-nav">
      <div className="nav-inner">
        <Link href="/" className="brand" aria-label="Tutoring home">
          <span className="brand-mark">T</span>
          <span className="brand-text">Tutoring</span>
        </Link>

        <div className="nav-actions">
          {loaded && user ? (
            <>
              <span className="nav-email">{user.email || "Signed in"}</span>
              <span className="token-counter" title={`${tokenSummary?.heldTokens || 0} tokens held`}>
                {tokenSummary?.availableTokens ?? 0} tokens
              </span>
              <Link className="text-button" href="/profile">
                Student
              </Link>
              <Link className="text-button" href="/tutor/profile">
                Tutor
              </Link>
              <button className="text-button" onClick={() => signOut()}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <button className="text-button" onClick={() => signInWithEmail()}>
                Sign in
              </button>
              <button className="dark-button" onClick={() => signInWithEmail()}>
                Get started
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
