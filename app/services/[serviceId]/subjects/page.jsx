"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getCatalogueService, getServiceSubjects } from "@/lib/api";

export default function ServiceSubjectsPage() {
  const { serviceId } = useParams();
  const [service, setService] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      setLoading(true);
      setError("");

      try {
        const [nextService, nextSubjects] = await Promise.all([
          getCatalogueService(serviceId),
          getServiceSubjects(serviceId),
        ]);

        if (!cancelled) {
          setService(nextService);
          setSubjects(nextSubjects);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not load subjects.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (serviceId) {
      loadPage();
    }

    return () => {
      cancelled = true;
    };
  }, [serviceId]);

  if (loading) {
    return (
      <main className="service-flow-page">
        <p className="eyebrow">Loading</p>
      </main>
    );
  }

  if (error || !service) {
    return (
      <main className="service-flow-page">
        <div className="form-error">{error || "Service not found."}</div>
        <Link className="secondary-button" href={`/services/${serviceId}`}>
          Back to service
        </Link>
      </main>
    );
  }

  return (
    <main className="service-flow-page">
      <header className="service-flow-header">
        <Link className="auth-link" href={`/services/${service.id}`}>
          Back to {service.name}
        </Link>
        <p className="eyebrow">Choose subject</p>
        <h1>{service.name}</h1>
        <p>Pick the subject and level you want help with.</p>
      </header>

      <section className="subject-route-list">
        {subjects.map((subject) => (
          <article className="flow-panel subject-route-card" key={subject.id}>
            <div>
              <span>Subject</span>
              <h2>{subject.name}</h2>
            </div>
            <div className="level-actions left-align">
              {subject.levels.map((level) => (
                <Link
                  className="level-button"
                  href={`/services/${service.id}/subjects/${encodeURIComponent(subject.id)}/${encodeURIComponent(level)}/tutors`}
                  key={level}
                >
                  {level}
                </Link>
              ))}
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
