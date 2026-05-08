export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "";

export function requireApiBase() {
  if (!API_BASE) {
    throw new Error("Missing NEXT_PUBLIC_API_BASE.");
  }

  return API_BASE.replace(/\/$/, "");
}

export async function getSession() {
  const res = await fetch(`${requireApiBase()}/session`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw new Error("Failed to load session");
  }

  return await res.json();
}

export async function getStudentProfile() {
  const res = await fetch(`${requireApiBase()}/api/student/profile`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw new Error("Failed to load student profile");
  }

  return await res.json();
}

export async function updateStudentProfile({ displayName, school, yearLevel, subjects = [] }) {
  const res = await fetch(`${requireApiBase()}/api/student/profile`, {
    method: "PUT",
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ displayName, school, yearLevel, subjects }),
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || "Failed to update student profile");
  }

  return await res.json();
}

export async function getStudentTokenSummary() {
  const res = await fetch(`${requireApiBase()}/api/me/tokens`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw new Error("Failed to load token balance");
  }

  return await res.json();
}

export async function getCatalogueSubjects() {
  const res = await fetch(`${requireApiBase()}/api/catalogue/subjects`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to load subjects");
  }

  return await res.json();
}

export async function getCatalogueServices() {
  const res = await fetch(`${requireApiBase()}/api/catalogue/services`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to load services");
  }

  return await res.json();
}

export async function getCatalogueService(serviceId) {
  const res = await fetch(`${requireApiBase()}/api/catalogue/services/${encodeURIComponent(serviceId)}`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to load service");
  }

  return await res.json();
}

export async function getServiceSubjects(serviceId) {
  const res = await fetch(`${requireApiBase()}/api/catalogue/services/${encodeURIComponent(serviceId)}/subjects`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to load service subjects");
  }

  return await res.json();
}

export async function getTutors({ subjectId, level } = {}) {
  const params = new URLSearchParams();
  if (subjectId) {
    params.set("subjectId", subjectId);
  }
  if (level) {
    params.set("level", level);
  }

  const suffix = params.toString() ? `?${params.toString()}` : "";
  const res = await fetch(`${requireApiBase()}/api/tutors${suffix}`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to load tutors");
  }

  return await res.json();
}

export async function getTutorSlots({ tutorUserId, durationMinutes = 60, from, to }) {
  const params = new URLSearchParams({
    tutorUserId,
    durationMinutes: String(durationMinutes),
  });
  if (from) {
    params.set("from", from);
  }
  if (to) {
    params.set("to", to);
  }

  const res = await fetch(`${requireApiBase()}/api/scheduling/slots?${params.toString()}`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Failed to load tutor slots");
  }

  return await res.json();
}

export async function createBooking({
  tutorUserId,
  serviceId,
  subjectId,
  subjectName,
  level,
  startAtUtc,
  endAtUtc,
  durationMinutes = 60,
}) {
  const resolvedEndAtUtc = endAtUtc || new Date(new Date(startAtUtc).getTime() + durationMinutes * 60000).toISOString();

  const res = await fetch(`${requireApiBase()}/api/tutoring-requests`, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tutorUserId,
      serviceId,
      subjectId,
      subjectName,
      timezone: "Australia/Melbourne",
      level,
      startAtUtc,
      endAtUtc: resolvedEndAtUtc,
    }),
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || "Failed to create tutoring request");
  }

  return await res.json();
}

export async function cancelBooking({ bookingId }) {
  const res = await fetch(`${requireApiBase()}/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || "Failed to cancel booking");
  }

  return await res.json();
}

export async function getStudentBookings() {
  const res = await fetch(`${requireApiBase()}/api/student/bookings`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw new Error("Failed to load bookings");
  }

  return await res.json();
}

export async function getTutorBookings() {
  const res = await fetch(`${requireApiBase()}/api/tutor/bookings`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw new Error("Failed to load tutor bookings");
  }

  return await res.json();
}

export async function updateTutorBookingStatus({ bookingId, status }) {
  const res = await fetch(`${requireApiBase()}/api/tutor/bookings/${encodeURIComponent(bookingId)}/status`, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ status }),
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || "Failed to update booking");
  }

  return await res.json();
}

export async function getTutorProfile() {
  const res = await fetch(`${requireApiBase()}/api/tutor/profile`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    throw new Error("Failed to load tutor profile");
  }

  return await res.json();
}

export async function updateTutorProfile({ displayName, availability = [], subjects = [] }) {
  const res = await fetch(`${requireApiBase()}/api/tutor/profile`, {
    method: "PUT",
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ displayName, availability, subjects }),
  });

  if (res.status === 401) {
    return null;
  }

  if (!res.ok) {
    const message = await res.text();
    throw new Error(message || "Failed to update tutor profile");
  }

  return await res.json();
}
