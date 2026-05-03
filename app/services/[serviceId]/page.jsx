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
  const [selectedSlotDay, setSelectedSlotDay] = useState("");
  const [weekStart, setWeekStart] = useState(() => getStartOfWeek(new Date()));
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
        setSelectedSlotDay("");
        return;
      }

      setSlots([]);
      setSelectedSlotDay("");
      setSlotsLoading(true);
      setError("");
      setMessage("");

      try {
        const result = await getTutorSlots({
          tutorUserId: selectedTutor.userId,
          durationMinutes: service.durationMinutes || 60,
          from: weekStart.toISOString(),
          to: addDays(weekStart, 7).toISOString(),
        });

        if (!cancelled) {
          const nextSlots = result.slots || [];
          setSlots(nextSlots);
          setSelectedSlotDay(getSlotDayKey(nextSlots[0]?.startAtUtc));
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
  }, [selectedTutor, service, weekStart]);

  const selectedSubject = useMemo(
    () => subjects.find((subject) => subject.id === selectedSubjectId),
    [selectedSubjectId, subjects],
  );
  const slotDays = useMemo(() => buildSlotDays(slots), [slots]);
  const visibleSlots = useMemo(
    () => slots.filter((slot) => !selectedSlotDay || getSlotDayKey(slot.startAtUtc) === selectedSlotDay),
    [selectedSlotDay, slots],
  );
  const weekDays = useMemo(() => buildWeekDays(weekStart, slotDays), [slotDays, weekStart]);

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
      setSlots((currentSlots) => {
        const nextSlots = currentSlots.filter((currentSlot) => currentSlot.startAtUtc !== slot.startAtUtc);

        if (!nextSlots.some((currentSlot) => getSlotDayKey(currentSlot.startAtUtc) === selectedSlotDay)) {
          setSelectedSlotDay(getSlotDayKey(nextSlots[0]?.startAtUtc));
        }

        return nextSlots;
      });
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
            {selectedTutor ? (
              <div className="calendar-toolbar">
                <button
                  className="secondary-button compact-button"
                  onClick={() => setWeekStart((current) => addDays(current, -7))}
                  type="button"
                >
                  Previous
                </button>
                <strong>{formatWeekRange(weekStart)}</strong>
                <button
                  className="secondary-button compact-button"
                  onClick={() => setWeekStart((current) => addDays(current, 7))}
                  type="button"
                >
                  Next
                </button>
              </div>
            ) : null}
            {selectedTutor ? (
              <div className="day-picker calendar-days" aria-label="Available days">
                {weekDays.map((day) => (
                  <button
                    className={`day-button ${selectedSlotDay === day.key ? "selected" : ""}`}
                    key={day.key}
                    onClick={() => setSelectedSlotDay(day.key)}
                    disabled={day.count === 0}
                    type="button"
                  >
                    <span>{day.label}</span>
                    <small>{day.count === 0 ? "No slots" : `${day.count} slots`}</small>
                  </button>
                ))}
              </div>
            ) : null}
            <div className="slot-grid">
              {visibleSlots.map((slot) => (
                <button className="slot-button" key={slot.startAtUtc} onClick={() => handleBook(slot)}>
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

function buildSlotDays(slots) {
  const days = new Map();

  for (const slot of slots) {
    const key = getSlotDayKey(slot.startAtUtc);
    if (!key) {
      continue;
    }

    const current = days.get(key);
    days.set(key, {
      key,
      label: formatSlotDate(slot.startAtUtc),
      count: current ? current.count + 1 : 1,
    });
  }

  return Array.from(days.values());
}

function buildWeekDays(weekStart, slotDays) {
  const slotDayMap = new Map(slotDays.map((day) => [day.key, day]));

  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const key = getSlotDayKey(date.toISOString());
    const slotDay = slotDayMap.get(key);

    return {
      key,
      label: formatSlotDate(date.toISOString()),
      count: slotDay?.count || 0,
    };
  });
}

function getSlotDayKey(value) {
  if (!value) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Australia/Sydney",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return year && month && day ? `${year}-${month}-${day}` : "";
}

function getStartOfWeek(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  const day = date.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + mondayOffset);
  return date;
}

function addDays(value, days) {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}

function formatWeekRange(weekStart) {
  const weekEnd = addDays(weekStart, 6);
  const formatter = new Intl.DateTimeFormat("en-AU", {
    month: "short",
    day: "numeric",
  });

  return `${formatter.format(weekStart)} - ${formatter.format(weekEnd)}`;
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
