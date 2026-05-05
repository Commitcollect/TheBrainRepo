"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getTutorBookings, getTutorProfile, updateTutorBookingStatus } from "@/lib/api";
import { getUser } from "@/lib/auth";

export default function TutorProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [bookings, setBookings] = useState([]);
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

      const [nextProfile, bookingResult] = await Promise.all([
        getTutorProfile(),
        getTutorBookings(),
      ]);
      if (cancelled) {
        return;
      }

      if (nextProfile && !nextProfile.isComplete) {
        router.replace("/tutor/onboarding");
        return;
      }

      setProfile(nextProfile);
      setBookings(Array.isArray(bookingResult?.bookings) ? bookingResult.bookings : []);
      setLoading(false);
    }

    load().catch((error) => {
      if (!cancelled) {
        setBookingsError(error?.message || "Could not load tutor profile.");
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleStatusUpdate(bookingId, status) {
    setUpdatingBookingId(bookingId);
    setBookingsError("");

    try {
      const updated = await updateTutorBookingStatus({ bookingId, status });
      if (!updated) {
        router.replace("/auth/login");
        return;
      }

      setBookings((current) => current.map((booking) => (
        booking.bookingId === bookingId ? updated : booking
      )));
    } catch (error) {
      setBookingsError(error?.message || "Could not update booking.");
    } finally {
      setUpdatingBookingId("");
    }
  }

  if (loading) {
    return (
      <section className="profile-page">
        <div className="profile-card">
          <p className="profile-muted">Loading tutor profile...</p>
        </div>
      </section>
    );
  }

  return (
    <section className="profile-page">
      <div className="profile-header">
        <p className="eyebrow">Tutor profile</p>
        <h1>Tutor details</h1>
        <p>These details are stored in TutoringTutors.</p>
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
            <dt>Availability</dt>
            <dd>
              {profile?.availability?.length
                ? profile.availability.join(", ")
                : "Not provided"}
            </dd>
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
          <Link className="primary-button" href="/tutor/onboarding">
            Edit tutor details
          </Link>
          <Link className="secondary-button" href="/">
            Back home
          </Link>
        </div>
      </div>

      <div className="profile-card bookings-card">
        <div className="section-heading">
          <p className="eyebrow">Bookings</p>
          <h2>Booking requests</h2>
        </div>

        {bookingsError ? <div className="form-error">{bookingsError}</div> : null}

        {bookings.length === 0 ? (
          <p className="profile-muted">No booking requests yet.</p>
        ) : (
          <div className="booking-list">
            {bookings.map((booking) => {
              const isPending = booking.status === "TOKEN_HELD";
              const isUpdating = updatingBookingId === booking.bookingId;

              return (
                <article className="booking-row tutor-booking-row" key={booking.bookingId}>
                  <div>
                    <h3>{booking.subjectName || booking.subjectId} {booking.level}</h3>
                    <p>{formatBookingTime(booking.startAtUtc, booking.endAtUtc)}</p>
                    <p>{booking.studentDisplayName || booking.studentEmail || "Student"}</p>
                    {booking.studentTokenPrice ? (
                      <p>{booking.studentTokenPrice} tokens held</p>
                    ) : null}
                  </div>
                  <div>
                    <span className="booking-status">{booking.status || "Booked"}</span>
                    {isPending ? (
                      <div className="booking-actions">
                        <button
                          className="secondary-button compact-button"
                          disabled={isUpdating}
                          onClick={() => handleStatusUpdate(booking.bookingId, "DECLINED")}
                          type="button"
                        >
                          Deny
                        </button>
                        <button
                          className="primary-button compact-button"
                          disabled={isUpdating}
                          onClick={() => handleStatusUpdate(booking.bookingId, "CONFIRMED")}
                          type="button"
                        >
                          Confirm
                        </button>
                      </div>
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
