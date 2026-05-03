"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  createBooking,
  getCatalogueService,
  getServiceSubjects,
  getTutorSlots,
  getTutors,
} from "@/lib/api";
import { signInWithEmail } from "@/lib/auth";

export default function ServiceDetailPage() {
  const { serviceId } = useParams();
  const [service, setService] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [selectedLevel, setSelectedLevel] = useState("");
  const [tutors, setTutors] = useState([]);
  const [selectedTutor, setSelectedTutor] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tutorsLoading, setTutorsLoading] = useState(false);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadService() {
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

  useEffect(() => {
    let cancelled = false;

    async function loadTutors() {
      if (!selectedSubjectId || !selectedLevel || !service?.isBookable) {
        setTutors([]);
        setSelectedTutor(null);
        setSlots([]);
        return;
      }

      setTutorsLoading(true);
      setError("");
      setMessage("");
      setSelectedTutor(null);
      setSlots([]);

      try {
        const result = await getTutors({
          subjectId: selectedSubjectId,
          level: selectedLevel,
        });

        if (!cancelled) {
          setTutors(result.tutors || []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not load tutors.");
        }
      } finally {
        if (!cancelled) {
          setTutorsLoading(false);
        }
      }
    }

    loadTutors();

    return () => {
      cancelled = true;
    };
  }, [selectedSubjectId, selectedLevel, service]);

  useEffect(() => {
    let cancelled = false;

    async function loadSlots() {
      if (!selectedTutor || !service?.isBookable) {
        setSlots([]);
        return;
      }

      setSlots([]);
      setSlotsLoading(true);
      setError("");
      setMessage("");

      try {
        const result = await getTutorSlots({
          tutorUserId: selectedTutor.userId,
          durationMinutes: service.durationMinutes || 60,
        });

        if (!cancelled) {
          setSlots(result.slots || []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || "Could not load slots.");
        }
      } finally {
        if (!cancelled) {
          setSlotsLoading(false);
        }
      }
    }

    loadSlots();

    return () => {
      cancelled = true;
    };
  }, [selectedTutor, service]);

  const selectedSubject = useMemo(
    () => subjects.find((subject) => subject.id === selectedSubjectId),
    [selectedSubjectId, subjects],
  );

  async function handleBook(slot) {
    if (!selectedTutor || !selectedSubject || !selectedLevel) {
      return;
    }

    setError("");
    setMessage("");

    try {
      const booking = await createBooking({
        tutorUserId: selectedTutor.userId,
        subjectId: selectedSubject.id,
        subjectName: selectedSubject.name,
        level: selectedLevel,
        startAtUtc: slot.startAtUtc,
        durationMinutes: service.durationMinutes || 60,
      });

      if (!booking) {
        signInWithEmail();
        return;
      }

      setMessage("Booking request created.");
      setSlots((currentSlots) =>
        currentSlots.filter((currentSlot) => currentSlot.startAtUtc !== slot.startAtUtc),
      );
    } catch (bookError) {
      setError(bookError.message || "Could not create booking.");
    }
  }

  if (loading) {
    return (
      <main className="service-flow-page">
        <p className="eyebrow">Loading</p>
      </main>
    );
  }

  if (error && !service) {
    return (
      <main className="service-flow-page">
        <div className="form-error">{error}</div>
        <Link className="secondary-button" href="/">
          Back to services
        </Link>
      </main>
    );
  }

  return (
    <main className="service-flow-page">
      <header className="service-flow-header">
        <Link className="auth-link" href="/">
          Back to services
        </Link>
        <p className="eyebrow">{service.eyebrow || service.category}</p>
        <h1>{service.name}</h1>
        <p>{service.description}</p>
      </header>

      {!service.isBookable ? (
        <section className="flow-panel">
          <p className="eyebrow">Resource library</p>
          <h2>Resources are coming next.</h2>
          <p className="profile-muted">
            This service is in the catalogue now. The next build can attach videos,
            notes, files, and topic filters to it.
          </p>
        </section>
      ) : (
        <section className="flow-grid">
          <StepPanel step="01" title="Pick a subject">
            <div className="selector-grid">
              {subjects.map((subject) => (
                <button
                  className={`select-card ${selectedSubjectId === subject.id ? "selected" : ""}`}
                  key={subject.id}
                  onClick={() => {
                    setSelectedSubjectId(subject.id);
                    setSelectedLevel("");
                  }}
                >
                  <span>{subject.name}</span>
                </button>
              ))}
            </div>
          </StepPanel>

          <StepPanel step="02" title="Choose level">
            {selectedSubject ? (
              <div className="level-actions left-align">
                {selectedSubject.levels.map((level) => (
                  <button
                    className={`level-button ${selectedLevel === level ? "selected" : ""}`}
                    key={level}
                    onClick={() => setSelectedLevel(level)}
                  >
                    {level}
                  </button>
                ))}
              </div>
            ) : (
              <p className="profile-muted">Choose a subject first.</p>
            )}
          </StepPanel>

          <StepPanel step="03" title="Choose tutor">
            {tutorsLoading ? <p className="profile-muted">Loading tutors...</p> : null}
            {!tutorsLoading && selectedSubjectId && selectedLevel && tutors.length === 0 ? (
              <p className="profile-muted">No tutors found for this subject and level yet.</p>
            ) : null}
            <div className="selector-grid">
              {tutors.map((tutor) => (
                <button
                  className={`select-card ${selectedTutor?.userId === tutor.userId ? "selected" : ""}`}
                  key={tutor.userId}
                  onClick={() => setSelectedTutor(tutor)}
                >
                  <span>{tutor.email || "Tutor"}</span>
                  <small>{formatTutorSubjects(tutor.subjects)}</small>
                </button>
              ))}
            </div>
          </StepPanel>

          <StepPanel step="04" title="Book a slot">
            {slotsLoading ? <p className="profile-muted">Loading slots...</p> : null}
            {!slotsLoading && selectedTutor && slots.length === 0 ? (
              <p className="profile-muted">No open slots for this tutor right now.</p>
            ) : null}
            <div className="slot-grid">
              {slots.slice(0, 12).map((slot) => (
                <button className="slot-button" key={slot.startAtUtc} onClick={() => handleBook(slot)}>
                  <span>{formatSlotDate(slot.startAtUtc)}</span>
                  <strong>{formatSlotTime(slot.startAtUtc)}</strong>
                </button>
              ))}
            </div>
          </StepPanel>
        </section>
      )}

      {message ? <div className="success-message">{message}</div> : null}
      {error && service ? <div className="form-error">{error}</div> : null}
    </main>
  );
}

function StepPanel({ step, title, children }) {
  return (
    <article className="flow-panel">
      <span>{step}</span>
      <h2>{title}</h2>
      {children}
    </article>
  );
}

function formatTutorSubjects(subjects = []) {
  return subjects.map((subject) => `${subject.name} ${subject.level}`).join(", ");
}

function formatSlotDate(value) {
  return new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

function formatSlotTime(value) {
  return new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}
