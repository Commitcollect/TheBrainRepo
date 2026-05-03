"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { getCatalogueService } from "@/lib/api";

export default function ServiceDetailPage() {
  const { serviceId } = useParams();
  const router = useRouter();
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
          if (nextService.isBookable) {
            router.replace(`/services/${nextService.id}/subjects`);
            return;
          }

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
  }, [router, serviceId]);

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
          <button className="primary-button" type="button" disabled>
            Coming soon
          </button>
          <Link className="secondary-button" href="/#services">
            View all services
          </Link>
        </div>
      </header>
    </main>
  );
}
