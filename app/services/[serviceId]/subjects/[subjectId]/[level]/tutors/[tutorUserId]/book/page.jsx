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

const timeZone = "Australia/Melbourne";

export default function BookTutorSlotPage() {
  const params = useParams();
  const serviceId = params.serviceId;
  const subjectId = decodeURIComponent(params.subjectId || "");
  const level = decodeURIComponent(params.level || "");
  const tutorUserId = decodeURIComponent(params.tutorUserId || "");
  const [service, setService] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [tutors, setTutors] = useState([]);
  const [slots, setSlots] = useState([]);
  const [selectedSlotDay, setSelectedSlotDay] = useState("");
  const [weekStart, setWeekStart] = useState(() => getStartOfWeek(new Date()));
  const [loading, setLoading] = useState(true);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pendingSlot, setPendingSlot] = useState(null);
  const [bookingLoading, setBookingLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadContext() {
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
          setError(loadError.message || "Could not load booking page.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (serviceId && subjectId && level) {
      loadContext();
    }

    return () => {
      cancelled = true;
    };
  }, [level, serviceId, subjectId]);

  useEffect(() => {
    let cancelled = false;

    async function loadSlots() {
      if (!service || !tutorUserId) {
        return;
      }

      setSlots([]);
      setSelectedSlotDay("");
      setSlotsLoading(true);
      setError("");
      setMessage("");

      try {
        const result = await getTutorSlots({
          tutorUserId,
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
  }, [service, tutorUserId, weekStart]);

  const subject = useMemo(
    () => subjects.find((nextSubject) => nextSubject.id === subjectId),
    [subjectId, subjects],
  );
  const tutor = useMemo(
    () => tutors.find((nextTutor) => nextTutor.userId === tutorUserId),
    [tutorUserId, tutors],
  );
  const slotDays = useMemo(() => buildSlotDays(slots), [slots]);
  const weekDays = useMemo(() => buildWeekDays(weekStart, slotDays), [slotDays, weekStart]);
  const visibleSlots = useMemo(
    () => slots.filter((slot) => !selectedSlotDay || getSlotDayKey(slot.startAtUtc) === selectedSlotDay),
    [selectedSlotDay, slots],
  );

  async function handleBook() {
    const slot = pendingSlot;
    if (!service || !subject) {
      return;
    }

    setError("");
    setMessage("");
    setBookingLoading(true);

    try {
      const booking = await createBooking({
        tutorUserId,
        serviceId,
        subjectId,
        subjectName: subject.name,
        level,
        startAtUtc: slot.startAtUtc,
        endAtUtc: slot.endAtUtc,
        durationMinutes: service.durationMinutes || 60,
      });

      if (!booking) {
        signInWithEmail();
        return;
      }

      setMessage("Booking request created.");
      setPendingSlot(null);
      window.dispatchEvent(new Event("tokens:updated"));
      setSlots((currentSlots) => {
        const nextSlots = currentSlots.filter((currentSlot) => currentSlot.startAtUtc !== slot.startAtUtc);

        if (!nextSlots.some((currentSlot) => getSlotDayKey(currentSlot.startAtUtc) === selectedSlotDay)) {
          setSelectedSlotDay(getSlotDayKey(nextSlots[0]?.startAtUtc));
        }

        return nextSlots;
      });
    } catch (bookError) {
      setError(bookError.message || "Could not create booking.");
    } finally {
      setBookingLoading(false);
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
        <Link className="secondary-button" href={`/services/${serviceId}/subjects/${subjectId}/${level}/tutors`}>
          Back to tutors
        </Link>
      </main>
    );
  }

  return (
    <main className="service-flow-page">
      <header className="service-flow-header">
        <Link className="auth-link" href={`/services/${serviceId}/subjects/${encodeURIComponent(subjectId)}/${encodeURIComponent(level)}/tutors`}>
          Back to tutors
        </Link>
        <p className="eyebrow">Book slot</p>
        <h1>{subject?.name || subjectId} {level}</h1>
        <p>{tutor ? `Choose a time with ${getTutorLabel(tutor)}.` : "Choose an available time with this tutor."}</p>
      </header>

      <section className="flow-panel booking-calendar-panel">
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

        <div className="day-picker calendar-days" aria-label="Available days">
          {weekDays.map((day) => (
            <button
              className={`day-button ${selectedSlotDay === day.key ? "selected" : ""}`}
              disabled={day.count === 0}
              key={day.key}
              onClick={() => setSelectedSlotDay(day.key)}
              type="button"
            >
              <span>{day.label}</span>
              <small>{day.count === 0 ? "No slots" : `${day.count} slots`}</small>
            </button>
          ))}
        </div>

        {slotsLoading ? <p className="profile-muted">Loading slots...</p> : null}
        {!slotsLoading && slots.length === 0 ? (
          <p className="profile-muted">No open slots for this tutor in this week.</p>
        ) : null}

        <div className="slot-grid">
          {visibleSlots.map((slot) => (
            <button className="slot-button" key={slot.startAtUtc} onClick={() => setPendingSlot(slot)} type="button">
              <span>{formatSlotDate(slot.startAtUtc)}</span>
              <strong>{formatSlotTimeRange(slot.startAtUtc, slot.endAtUtc)}</strong>
            </button>
          ))}
        </div>
      </section>

      {pendingSlot ? (
        <section className="confirmation-panel" aria-label="Confirm booking">
          <div>
            <p className="eyebrow">Confirm request</p>
            <h2>{subject?.name || subjectId} {level}</h2>
            <p>{formatSlotDate(pendingSlot.startAtUtc)}, {formatSlotTimeRange(pendingSlot.startAtUtc, pendingSlot.endAtUtc)}</p>
            <p>{tutor ? `Tutor: ${getTutorLabel(tutor)}` : "Tutor selected"}</p>
            <p>50 tokens will be held until the tutor responds.</p>
          </div>
          <div className="confirmation-actions">
            <button className="secondary-button compact-button" disabled={bookingLoading} onClick={() => setPendingSlot(null)} type="button">
              Back
            </button>
            <button className="primary-button compact-button" disabled={bookingLoading} onClick={() => handleBook()} type="button">
              {bookingLoading ? "Sending..." : "Send request"}
            </button>
          </div>
        </section>
      ) : null}

      {message ? <div className="success-message">{message}</div> : null}
      {error && service ? <div className="form-error">{error}</div> : null}
    </main>
  );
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
    timeZone,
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
    timeZone,
  });

  return `${formatter.format(weekStart)} - ${formatter.format(weekEnd)}`;
}

function formatSlotDate(value) {
  return new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone,
  }).format(new Date(value));
}

function formatSlotTime(value) {
  return new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(value));
}

function formatSlotTimeRange(startAtUtc, endAtUtc) {
  if (!endAtUtc) {
    return formatSlotTime(startAtUtc);
  }

  return `${formatSlotTime(startAtUtc)} - ${formatSlotTime(endAtUtc)}`;
}

function getTutorLabel(tutor) {
  return tutor.displayName || tutor.email || "Tutor";
}
