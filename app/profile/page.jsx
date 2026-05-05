"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cancelBooking, getStudentBookings, getStudentProfile, getTutors } from "@/lib/api";
import { getUser } from "@/lib/auth";

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [tutorsById, setTutorsById] = useState({});
  const [bookingsError, setBookingsError] = useState("");
  const [updatingBookingId, setUpdatingBookingId] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const user = await getUser();
      if (!user) {
        router.replace("/auth/login");
        return;
      }

      const [nextProfile, bookingResult, tutorResult] = await Promise.all([
        getStudentProfile(),
        getStudentBookings(),
        getTutors(),
      ]);

      if (cancelled) {
        return;
      }

      if (nextProfile && !nextProfile.isComplete) {
        router.replace("/onboarding");
        return;
      }

      setProfile(nextProfile);
      setBookings(Array.isArray(bookingResult?.bookings) ? bookingResult.bookings : []);
      setTutorsById(buildTutorMap(tutorResult?.tutors));
      setLoading(false);
    }

    load().catch((error) => {
      if (!cancelled) {
        setBookingsError(error?.message || "Could not load your profile.");
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleCancelBooking(booking) {
    const refundPercent = isLateCancellation(booking.startAtUtc) ? "80%" : "100%";
    const ok = window.confirm(`Cancel this booking? You will receive a ${refundPercent} token refund.`);
    if (!ok) {
      return;
    }

    setUpdatingBookingId(booking.bookingId);
    setBookingsError("");

    try {
      const result = await cancelBooking({ bookingId: booking.bookingId });
      if (!result) {
        router.replace("/auth/login");
        return;
      }

      setBookings((current) => current.map((item) => (
        item.bookingId === booking.bookingId
          ? { ...item, status: result.status, tokenStatus: result.tokenStatus }
          : item
      )));
      window.dispatchEvent(new Event("tokens:updated"));
    } catch (error) {
      setBookingsError(error?.message || "Could not cancel booking.");
    } finally {
      setUpdatingBookingId("");
    }
  }

  if (loading) {
    return (
      <section className="profile-page">
        <div className="profile-card">
          <p className="profile-muted">Loading profile...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="profile-page">
      <div className="profile-header">
        <p className="eyebrow">Student profile</p>
        <h1>Your details</h1>
        <p>These are the student details captured during onboarding.</p>
      </div>

      <div className="profile-card">
        <dl className="detail-list">
          <div>
            <dt>Name</dt>
            <dd>{profile?.displayName || "Not provided"}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{profile?.email || "Not provided"}</dd>
          </div>
          <div>
            <dt>School</dt>
            <dd>{profile?.school || "Not provided"}</dd>
          </div>
          <div>
            <dt>Year level</dt>
            <dd>{profile?.yearLevel || "Not provided"}</dd>
          </div>
          <div>
            <dt>Subjects</dt>
            <dd>
              {profile?.subjects?.length
                ? profile.subjects.map((subject) => `${subject.name} ${subject.level}`).join(", ")
                : "Not provided"}
            </dd>
          </div>
          <div>
            <dt>Profile status</dt>
            <dd>{profile?.isComplete ? "Complete" : "Incomplete"}</dd>
          </div>
        </dl>

        <div className="profile-actions">
          <Link className="primary-button" href="/onboarding">
            Edit details
          </Link>
          <Link className="secondary-button" href="/">
            Back home
          </Link>
        </div>
      </div>

      <div className="profile-card bookings-card">
        <div className="section-heading">
          <p className="eyebrow">Bookings</p>
          <h2>Your booked sessions</h2>
        </div>

        {bookingsError ? <div className="form-error">{bookingsError}</div> : null}

        {bookings.length === 0 ? (
          <p className="profile-muted">No sessions booked yet.</p>
        ) : (
          <div className="booking-list">
            {bookings.map((booking) => {
              const canCancel = booking.status === "TOKEN_HELD" || booking.status === "CONFIRMED";
              const isUpdating = updatingBookingId === booking.bookingId;
              const actionLabel = booking.status === "TOKEN_HELD" ? "Remove request" : "Cancel session";

              return (
                <article className="booking-row" key={booking.bookingId}>
                  <div>
                    <h3>{booking.subjectName || booking.subjectId} {booking.level}</h3>
                    <p>{formatBookingTime(booking.startAtUtc, booking.endAtUtc)}</p>
                    {booking.studentTokenPrice ? <p>{booking.studentTokenPrice} tokens held</p> : null}
                  </div>
                  <div>
                    <span className="booking-tutor">{getTutorName(booking.tutorUserId, tutorsById)}</span>
                    <span className="booking-status">{booking.status || "Booked"}</span>
                    {canCancel ? (
                      <button className="secondary-button compact-button" disabled={isUpdating} onClick={() => handleCancelBooking(booking)} type="button">
                        {isUpdating ? "Cancelling..." : actionLabel}
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function isLateCancellation(startAtUtc) {
  if (!startAtUtc) {
    return false;
  }

  const start = new Date(startAtUtc).getTime();
  return start - Date.now() < 12 * 60 * 60 * 1000;
}

function buildTutorMap(tutors = []) {
  return Object.fromEntries(
    tutors.map((tutor) => [
      tutor.userId,
      tutor.displayName || tutor.email || "Tutor",
    ]),
  );
}

function getTutorName(tutorUserId, tutorsById) {
  return tutorsById[tutorUserId] || "Tutor";
}

function formatBookingTime(startAtUtc, endAtUtc) {
  if (!startAtUtc) {
    return "Time not provided";
  }

  const start = new Date(startAtUtc);
  const end = endAtUtc ? new Date(endAtUtc) : null;
  const dateFormatter = new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "Australia/Melbourne",
  });
  const timeFormatter = new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Melbourne",
  });

  return end
    ? `${dateFormatter.format(start)}, ${timeFormatter.format(start)} - ${timeFormatter.format(end)}`
    : `${dateFormatter.format(start)}, ${timeFormatter.format(start)}`;
}
