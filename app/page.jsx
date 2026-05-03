"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getCatalogueServices, getStudentProfile } from "@/lib/api";
import { getUser, signInWithEmail, signOut } from "@/lib/auth";

const serviceVisuals = {
  "one-on-one-tutoring": { icon: "T", tone: "blue" },
  "group-sessions": { icon: "G", tone: "purple" },
  "ia-feedback": { icon: "IA", tone: "teal" },
  "past-paper-videos": { icon: "PP", tone: "red" },
  "content-videos": { icon: "CV", tone: "orange" },
  "notes-revision-sheets": { icon: "N", tone: "green" },
};

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [displayName, setDisplayName] = useState("");
  const [services, setServices] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [serviceError, setServiceError] = useState("");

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

            if (!cancelled) {
              setDisplayName(profile?.displayName || "");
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

  useEffect(() => {
    let cancelled = false;

    async function loadServices() {
      try {
        const nextServices = await getCatalogueServices();
        if (!cancelled) {
          setServices(nextServices);
        }
      } catch (error) {
        if (!cancelled) {
          setServiceError(error.message || "Could not load services.");
        }
      }
    }

    loadServices();

    return () => {
      cancelled = true;
    };
  }, []);

  const tutoringServices = services.filter((service) => service.category === "Tutoring");
  const resourceServices = services.filter((service) => service.category !== "Tutoring");

  return (
    <div className="home">
      <section className="hero">
        <p className="eyebrow">IB specialist tutoring</p>
        <h1>Expert IB support, booked around your week.</h1>
        <p className="hero-copy">
          Choose a service, pick your subject and level, then book an available
          session with a tutor.
        </p>
        <div className="hero-actions">
          {loaded && user ? (
            <>
              <span className="session-pill">Signed in as {displayName || user.email || user.userId}</span>
              <button className="secondary-button" onClick={() => signOut()}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <button className="primary-button" onClick={() => signInWithEmail()}>
                Get started
              </button>
              <a className="secondary-button" href="#services">
                View services
              </a>
            </>
          )}
        </div>
      </section>

      <section className="service-catalogue" id="services" aria-label="Services">
        {serviceError ? <div className="form-error">{serviceError}</div> : null}
        <ServiceSection title="Tutoring" services={tutoringServices} />
        <ServiceSection title="Self-Study Resources" services={resourceServices} />
      </section>
    </div>
  );
}

function ServiceSection({ title, services }) {
  if (services.length === 0) {
    return null;
  }

  return (
    <div className="service-section">
      <h2>{title}</h2>
      <div className="service-grid">
        {services.map((service) => {
          const visual = serviceVisuals[service.id] || { icon: "S", tone: "green" };

          return (
            <article className={`service-card tone-${visual.tone}`} key={service.id}>
              <div className="service-icon" aria-hidden="true">
                {visual.icon}
              </div>
              <h3>{service.name}</h3>
              <p className="service-eyebrow">{service.eyebrow}</p>
              <p>{service.description}</p>
              <div className="service-card-footer">
                <Link className="service-link" href={service.isBookable ? `/services/${service.id}/subjects` : `/services/${service.id}`}>
                  View service
                </Link>
                <Link
                  className="service-arrow"
                  href={service.isBookable ? `/services/${service.id}/subjects` : `/services/${service.id}`}
                  aria-label={`View ${service.name}`}
                >
                  -&gt;
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
