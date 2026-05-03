"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getCatalogueService, getServiceSubjects } from "@/lib/api";

const subjectVisuals = {
  "mathematics-aa": { icon: "AA", title: "Math AA", subtitle: "Mathematics: Analysis & Approaches" },
  "mathematics-ai": { icon: "AI", title: "Math AI", subtitle: "Mathematics: Applications & Interpretation" },
  physics: { icon: "PH", title: "Physics", subtitle: "Physics" },
  chemistry: { icon: "CH", title: "Chemistry", subtitle: "Chemistry" },
  biology: { icon: "BI", title: "Biology", subtitle: "Biology" },
};

const serviceVisuals = {
  "one-on-one-tutoring": { icon: "1:1" },
  "group-sessions": { icon: "GR" },
  "ia-feedback": { icon: "IA" },
};

export default function ServiceSubjectsPage() {
  const { serviceId } = useParams();
  const [service, setService] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState(null);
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

  const serviceIcon = serviceVisuals[service?.id]?.icon || "S";
  const subjectCountLabel = useMemo(
    () => `${subjects.length} ${subjects.length === 1 ? "subject" : "subjects"} available`,
    [subjects.length],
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
        <div className="form-error">{error || "Service not found."}</div>
        <Link className="secondary-button" href="/">
          Back to services
        </Link>
      </main>
    );
  }

  return (
    <main className="service-flow-page service-subjects-page">
      <header className="subject-service-header">
        <Link className="auth-link" href="/#services">
          Services / {service.name}
        </Link>
        <div className="large-service-icon" aria-hidden="true">
          {serviceIcon}
        </div>
        <h1>{service.name}</h1>
        <p>{service.description}</p>
      </header>

      <section className="subject-card-section">
        <p className="eyebrow muted-eyebrow">{subjectCountLabel}</p>
        <div className="subject-card-grid">
          {subjects.map((subject) => {
            const visual = getSubjectVisual(subject);

            return (
              <button
                className="subject-choice-card"
                key={subject.id}
                onClick={() => setSelectedSubject(subject)}
                type="button"
              >
                <span className="subject-choice-icon" aria-hidden="true">
                  {visual.icon}
                </span>
                <span className="subject-choice-copy">
                  <strong>{visual.title}</strong>
                  <small>{visual.subtitle}</small>
                </span>
                <span className="subject-choice-arrow" aria-hidden="true">
                  -&gt;
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {selectedSubject ? (
        <LevelModal
          service={service}
          subject={selectedSubject}
          onClose={() => setSelectedSubject(null)}
        />
      ) : null}
    </main>
  );
}

function LevelModal({ service, subject, onClose }) {
  const visual = getSubjectVisual(subject);

  return (
    <div className="level-modal-backdrop" role="presentation">
      <section className="level-modal" role="dialog" aria-modal="true" aria-labelledby="level-modal-title">
        <button className="modal-close-button" onClick={onClose} type="button" aria-label="Close">
          x
        </button>
        <span className="modal-subject-icon" aria-hidden="true">
          {visual.icon}
        </span>
        <h2 id="level-modal-title">{visual.subtitle}</h2>
        <p>Which level are you studying?</p>

        <div className="modal-level-grid">
          {subject.levels.map((level) => (
            <Link
              className="modal-level-card"
              href={`/services/${service.id}/subjects/${encodeURIComponent(subject.id)}/${encodeURIComponent(level)}/tutors`}
              key={level}
            >
              <strong>{level}</strong>
              <span>{level === "HL" ? "Higher Level" : "Standard Level"}</span>
              <small>
                {level === "HL"
                  ? "Extended syllabus with additional HL-only topics"
                  : "Core syllabus content with foundational depth"}
              </small>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function getSubjectVisual(subject) {
  return subjectVisuals[subject.id] || {
    icon: (subject.name || "S").slice(0, 2).toUpperCase(),
    title: subject.name,
    subtitle: subject.name,
  };
}
