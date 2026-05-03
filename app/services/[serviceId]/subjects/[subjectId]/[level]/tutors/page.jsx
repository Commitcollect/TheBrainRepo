"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getCatalogueService, getServiceSubjects, getTutors } from "@/lib/api";

export default function TutorsForSubjectPage() {
  const params = useParams();
  const serviceId = params.serviceId;
  const subjectId = decodeURIComponent(params.subjectId || "");
  const level = decodeURIComponent(params.level || "");
  const [service, setService] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [tutors, setTutors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadTutors() {
      setLoading(true);
      setError("");

      try {
        const [nextService, nextSubjects, tutorResult] = await Promise.all([
          getCatalogueService(serviceId),
          getServiceSubjects(serviceId),
          getTutors({ subjectId, level }),
        ]);

        if (!cancelled) {
          setService(nextService);
          setSubjects(nextSubjects);
          setTutors(tutorResult.tutors || []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not load tutors.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (serviceId && subjectId && level) {
      loadTutors();
    }

    return () => {
      cancelled = true;
    };
  }, [level, serviceId, subjectId]);

  const subject = useMemo(
    () => subjects.find((nextSubject) => nextSubject.id === subjectId),
    [subjectId, subjects],
  );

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
        <div className="form-error">{error || "Could not load tutors."}</div>
        <Link className="secondary-button" href={`/services/${serviceId}/subjects`}>
          Back to subjects
        </Link>
      </main>
    );
  }

  return (
    <main className="service-flow-page">
      <header className="service-flow-header">
        <Link className="auth-link" href={`/services/${service.id}/subjects`}>
          Back to subjects
        </Link>
        <p className="eyebrow">Choose tutor</p>
        <h1>{subject?.name || subjectId} {level}</h1>
        <p>Select a tutor, then you can see their available calendar slots.</p>
      </header>

      {tutors.length === 0 ? (
        <section className="flow-panel">
          <p className="profile-muted">No tutors found for this subject and level yet.</p>
        </section>
      ) : (
        <section className="selector-grid tutor-route-list">
          {tutors.map((tutor) => (
            <Link
              className="select-card tutor-route-card"
              href={`/services/${service.id}/subjects/${encodeURIComponent(subjectId)}/${encodeURIComponent(level)}/tutors/${encodeURIComponent(tutor.userId)}/book`}
              key={tutor.userId}
            >
              <span>{getTutorLabel(tutor)}</span>
              <small>{formatTutorSubjects(tutor.subjects)}</small>
            </Link>
          ))}
        </section>
      )}
    </main>
  );
}

function formatTutorSubjects(subjects = []) {
  return subjects.map((subject) => `${subject.name} ${subject.level}`).join(", ");
}

function getTutorLabel(tutor) {
  return tutor.displayName || tutor.email || "Tutor";
}
