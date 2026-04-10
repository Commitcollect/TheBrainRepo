"use client";
import { useState } from "react";

function formatDate(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  return {
    day: d.toLocaleDateString("en-US", { weekday: "short" }),
    date: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    full: dateStr,
  };
}

function formatTime(time) {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour = h > 12 ? h - 12 : h === 0 ? 12 : h;
  return `${hour}:${m.toString().padStart(2, "0")} ${period}`;
}

export default function TimeSlotPicker({ availability, tutorName, onBook }) {
  const dates = Object.keys(availability).sort().slice(0, 7);
  const [selectedDate, setSelectedDate] = useState(dates[0] ?? null);
  const [selectedTime, setSelectedTime] = useState(null);
  const [booked, setBooked] = useState(false);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState("");

  const slots = selectedDate ? (availability[selectedDate] ?? []) : [];

  async function handleBook() {
    if (!selectedDate || !selectedTime) return;
    setBookingError("");
    setIsBooking(true);
    const result = await onBook?.({ date: selectedDate, time: selectedTime });
    setIsBooking(false);

    if (result?.ok) {
      setBooked(true);
      return;
    }
    setBookingError(result?.error ?? "Could not complete booking. Please try again.");
  }

  if (booked) {
    return (
      <div className="booked-confirmation">
        <div className="booked-icon">🎉</div>
        <h3>Session Booked!</h3>
        <p>
          Your session with <strong>{tutorName}</strong> is confirmed for{" "}
          <strong>
            {formatDate(selectedDate).date} at {formatTime(selectedTime)}
          </strong>
          .
        </p>
        <p className="booked-sub">Check your email for confirmation details.</p>
      </div>
    );
  }

  return (
    <div className="slot-picker">
      <h3 className="picker-title">Choose a Time</h3>

      {/* Date strip */}
      <div className="date-strip">
        {dates.map((d) => {
          const { day, date } = formatDate(d);
          const hasSlots = (availability[d] ?? []).length > 0;
          return (
            <button
              key={d}
              className={`date-btn ${selectedDate === d ? "active" : ""} ${!hasSlots ? "disabled" : ""}`}
              onClick={() => { setSelectedDate(d); setSelectedTime(null); }}
              disabled={!hasSlots}
            >
              <span className="day-label">{day}</span>
              <span className="date-label">{date}</span>
              {!hasSlots && <span className="no-slots-dot" />}
            </button>
          );
        })}
      </div>

      {/* Time grid */}
      {selectedDate && (
        <div className="time-section">
          {slots.length === 0 ? (
            <p className="no-slots">No available slots on this day.</p>
          ) : (
            <div className="time-grid">
              {slots.map((t) => (
                <button
                  key={t}
                  className={`time-btn ${selectedTime === t ? "active" : ""}`}
                  onClick={() => setSelectedTime(t)}
                >
                  {formatTime(t)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CTA */}
      <button
        className="book-btn"
        disabled={!selectedDate || !selectedTime || isBooking}
        onClick={handleBook}
      >
        {isBooking
          ? "Booking..."
          : selectedTime
          ? `Book ${formatDate(selectedDate).date} at ${formatTime(selectedTime)}`
          : "Select a time slot"}
      </button>
      {bookingError && <p className="book-error">{bookingError}</p>}

      <style jsx>{`
        .slot-picker {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 1.5rem;
        }
        .picker-title {
          font-family: var(--font-display);
          font-size: 1.1rem;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0 0 1.2rem;
          letter-spacing: -0.02em;
        }
        .date-strip {
          display: flex;
          gap: 0.4rem;
          overflow-x: auto;
          padding-bottom: 0.5rem;
          margin-bottom: 1.2rem;
          scrollbar-width: none;
        }
        .date-strip::-webkit-scrollbar { display: none; }
        .date-btn {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.15rem;
          padding: 0.6rem 0.9rem;
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: 10px;
          cursor: pointer;
          transition: all 0.15s;
          flex-shrink: 0;
          min-width: 60px;
          position: relative;
        }
        .date-btn:hover:not(.disabled) {
          border-color: var(--accent);
          background: var(--accent-glow);
        }
        .date-btn.active {
          background: var(--accent);
          border-color: var(--accent);
          color: white;
        }
        .date-btn.disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
        .day-label {
          font-size: 0.68rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          color: inherit;
        }
        .date-label {
          font-size: 0.78rem;
          font-weight: 600;
          color: inherit;
        }
        .time-section { margin-bottom: 1.2rem; }
        .no-slots {
          font-size: 0.875rem;
          color: var(--muted);
          font-style: italic;
        }
        .time-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
          gap: 0.5rem;
        }
        .time-btn {
          padding: 0.6rem;
          background: var(--bg);
          border: 1px solid var(--border);
          border-radius: 8px;
          font-size: 0.82rem;
          font-weight: 600;
          color: var(--text-primary);
          cursor: pointer;
          transition: all 0.15s;
          font-family: inherit;
        }
        .time-btn:hover {
          border-color: var(--accent);
          background: var(--accent-glow);
          color: var(--accent);
        }
        .time-btn.active {
          background: var(--accent);
          border-color: var(--accent);
          color: white;
        }
        .book-btn {
          width: 100%;
          padding: 0.85rem;
          background: var(--accent);
          color: white;
          border: none;
          border-radius: 10px;
          font-size: 0.95rem;
          font-weight: 700;
          cursor: pointer;
          transition: opacity 0.15s, transform 0.15s;
          font-family: inherit;
          letter-spacing: 0.01em;
        }
        .book-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
          transform: none;
        }
        .book-btn:not(:disabled):hover {
          opacity: 0.88;
          transform: translateY(-1px);
        }
        .book-error {
          margin: 0.6rem 0 0;
          font-size: 0.82rem;
          color: #B91C1C;
          font-weight: 600;
        }
        .booked-confirmation {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 2rem;
          text-align: center;
        }
        .booked-icon { font-size: 2.5rem; margin-bottom: 0.5rem; }
        .booked-confirmation h3 {
          font-family: var(--font-display);
          font-size: 1.3rem;
          font-weight: 700;
          color: var(--text-primary);
          margin: 0 0 0.5rem;
        }
        .booked-confirmation p {
          font-size: 0.9rem;
          color: var(--text-secondary);
          margin: 0 0 0.4rem;
          line-height: 1.6;
        }
        .booked-sub {
          font-size: 0.8rem !important;
          color: var(--muted) !important;
        }
      `}</style>
    </div>
  );
}
