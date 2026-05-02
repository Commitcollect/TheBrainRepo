"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getStudentProfile } from "@/lib/api";
import { getUser, signInWithEmail, signOut } from "@/lib/auth";

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      const isLoginReturn = new URLSearchParams(window.location.search).get("login") === "success";
      const maxAttempts = isLoginReturn ? 8 : 1;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const nextUser = await getUser();
        if (cancelled) {
          return;
        }

        if (nextUser || attempt === maxAttempts - 1) {
          if (nextUser) {
            const profile = await getStudentProfile();
            if (!cancelled && profile && !profile.isComplete) {
              router.replace("/onboarding");
              return;
            }
          }

          setUser(nextUser);
          setLoaded(true);

          if (isLoginReturn && nextUser) {
            window.history.replaceState({}, "", window.location.pathname);
          }

          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }

    loadSession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="home">
      <section className="hero">
        <p className="eyebrow">Fresh site shell</p>
        <h1>Build the next version from a clean base.</h1>
        <p className="hero-copy">
          The mock marketplace has been removed. This repo now has a simple
          frontend foundation, working Cognito sign-in, and the .NET API ready
          for the real product.
        </p>
        <div className="hero-actions">
          {loaded && user ? (
            <>
              <span className="session-pill">Signed in as {user.email || user.userId}</span>
              <button className="secondary-button" onClick={() => signOut()}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <button className="primary-button" onClick={() => signInWithEmail()}>
                Get started
              </button>
              <a className="secondary-button" href="#workspace">
                View workspace
              </a>
            </>
          )}
        </div>
      </section>

      <section className="workspace" id="workspace" aria-label="Project workspace">
        <div className="workspace-header">
          <p className="eyebrow">Workspace</p>
          <h2>Ready for the real website.</h2>
        </div>
        <div className="status-grid">
          <article>
            <span>01</span>
            <h3>Authentication</h3>
            <p>Cognito Hosted UI, API callback, and HttpOnly app session are in place.</p>
          </article>
          <article>
            <span>02</span>
            <h3>Frontend</h3>
            <p>The old demo pages are gone, leaving a lean Next.js surface to extend.</p>
          </article>
          <article>
            <span>03</span>
            <h3>Backend</h3>
            <p>The .NET Lambda API remains in the repo for user/session records.</p>
          </article>
        </div>
      </section>
    </div>
  );
}
