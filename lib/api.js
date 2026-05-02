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

export async function updateStudentProfile({ school, yearLevel, subjects = [] }) {
  const res = await fetch(`${requireApiBase()}/api/student/profile`, {
    method: "PUT",
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ school, yearLevel, subjects }),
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

export async function updateTutorProfile({ availability = [], subjects = [] }) {
  const res = await fetch(`${requireApiBase()}/api/tutor/profile`, {
    method: "PUT",
    credentials: "include",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ availability, subjects }),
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
