"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getCatalogueService } from "@/lib/api";

export default function ServiceDetailPage() {
  const { serviceId } = useParams();
  const [service, setService] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadService() {
      setLoading(true);
      setError("");

      try {
        const nextService = await getCatalogueService(serviceId);
        if (!cancelled) {
          setService(nextService);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not load service.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (serviceId) {
      loadService();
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
        <Link className="secondary-button" href="/">
          Back to services
        </Link>
      </main>
    );
  }

  return (
    <main className="service-flow-page">
      <header className="service-flow-header">
        <Link className="auth-link" href="/#services">
          Back to services
        </Link>
        <p className="eyebrow">{service.eyebrow || service.category}</p>
        <h1>{service.name}</h1>
        <p>{service.description}</p>
        <div className="route-actions">
          {service.isBookable ? (
            <Link className="primary-button" href={`/services/${service.id}/subjects`}>
              Choose subject
            </Link>
          ) : (
            <button className="primary-button" type="button" disabled>
              Coming soon
            </button>
          )}
          <Link className="secondary-button" href="/#services">
            View all services
          </Link>
        </div>
      </header>

      <section className="flow-grid route-step-grid">
        <StepPanel step="01" title="Service">
          <p className="profile-muted">Start with the type of support you want.</p>
        </StepPanel>
        <StepPanel step="02" title="Subject">
          <p className="profile-muted">Choose the IB subject and level.</p>
        </StepPanel>
        <StepPanel step="03" title="Tutor">
          <p className="profile-muted">Pick a tutor who teaches that subject.</p>
        </StepPanel>
        <StepPanel step="04" title="Book slot">
          <p className="profile-muted">Select an available time from their calendar.</p>
        </StepPanel>
      </section>
    </main>
  );
}

function StepPanel({ step, title, children }) {
  return (
    <article className="flow-panel route-step-panel">
      <span>{step}</span>
      <h2>{title}</h2>
      {children}
    </article>
  );
}
