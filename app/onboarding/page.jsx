"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getStudentProfile, updateStudentProfile } from "@/lib/api";
import { getUser } from "@/lib/auth";

const yearLevels = [
  "Year 7",
  "Year 8",
  "Year 9",
  "Year 10",
  "Year 11",
  "Year 12",
  "IB Year 1",
  "IB Year 2",
  "Other",
];

export default function OnboardingPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [school, setSchool] = useState("");
  const [yearLevel, setYearLevel] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const user = await getUser();
      if (!user) {
        router.replace("/auth/login");
        return;
      }

      const profile = await getStudentProfile();
      if (cancelled) {
        return;
      }

      setEmail(profile?.email || user.email || "");
      setSchool(profile?.school || "");
      setYearLevel(profile?.yearLevel || "");
      setLoading(false);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const profile = await updateStudentProfile({ school, yearLevel });
      if (!profile) {
        router.replace("/auth/login");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err?.message || "Could not save your details.");
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="auth-page">
        <div className="auth-panel">
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <form className="auth-panel onboarding-panel" onSubmit={handleSubmit}>
        <span className="eyebrow">Student details</span>
        <h1>Tell us about you.</h1>
        <p>We use these details to personalise the tutoring experience.</p>

        {error && <div className="form-error">{error}</div>}

        <label className="field">
          <span>Email</span>
          <input type="email" value={email} readOnly />
        </label>

        <label className="field">
          <span>School</span>
          <input
            type="text"
            value={school}
            onChange={(event) => setSchool(event.target.value)}
            placeholder="Your school"
            required
          />
        </label>

        <label className="field">
          <span>Year level</span>
          <select
            value={yearLevel}
            onChange={(event) => setYearLevel(event.target.value)}
            required
          >
            <option value="">Select year level</option>
            {yearLevels.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </select>
        </label>

        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save details"}
        </button>
      </form>
    </div>
  );
}
