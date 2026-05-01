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
