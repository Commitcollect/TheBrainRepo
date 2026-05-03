"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getCatalogueSubjects,
  getTutorProfile,
  updateTutorProfile,
} from "@/lib/api";
import { getUser } from "@/lib/auth";

const availabilityOptions = [
  "Weekday mornings",
  "Weekday afternoons",
  "Weekday evenings",
  "Saturday",
  "Sunday",
  "School holidays",
];

export default function TutorOnboardingPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [availability, setAvailability] = useState([]);
  const [catalogueSubjects, setCatalogueSubjects] = useState([]);
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedSubjectKeys = useMemo(
    () => new Set(selectedSubjects.map((subject) => `${subject.subjectId}:${subject.level}`)),
    [selectedSubjects]
  );
  const selectedAvailability = useMemo(() => new Set(availability), [availability]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const user = await getUser();
      if (!user) {
        router.replace("/auth/login");
        return;
      }

      const [profile, subjects] = await Promise.all([
        getTutorProfile(),
        getCatalogueSubjects(),
      ]);

      if (cancelled) {
        return;
      }

      setEmail(profile?.email || user.email || "");
      setDisplayName(profile?.displayName || "");
      setAvailability(Array.isArray(profile?.availability) ? profile.availability : []);
      setSelectedSubjects(Array.isArray(profile?.subjects) ? profile.subjects : []);
      setCatalogueSubjects(Array.isArray(subjects) ? subjects : []);
      setLoading(false);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [router]);

  function toggleAvailability(value) {
    setAvailability((current) => (
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value]
    ));
  }

  function toggleSubject(subject, level) {
    const key = `${subject.id}:${level}`;

    setSelectedSubjects((current) => {
      if (current.some((item) => `${item.subjectId}:${item.level}` === key)) {
        return current.filter((item) => `${item.subjectId}:${item.level}` !== key);
      }

      return [
        ...current,
        {
          subjectId: subject.id,
          name: subject.name,
          level,
        },
      ];
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    if (availability.length === 0) {
      setError("Select at least one availability option.");
      setSaving(false);
      return;
    }

    if (selectedSubjects.length === 0) {
      setError("Select at least one subject.");
      setSaving(false);
      return;
    }

    try {
      const profile = await updateTutorProfile({
        displayName,
        availability,
        subjects: selectedSubjects,
      });

      if (!profile) {
        router.replace("/auth/login");
        return;
      }

      router.replace("/tutor/profile");
      router.refresh();
    } catch (err) {
      setError(err?.message || "Could not save tutor profile.");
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
      <form className="auth-panel onboarding-panel wide-panel" onSubmit={handleSubmit}>
        <span className="eyebrow">Tutor profile</span>
        <h1>Set up tutoring.</h1>
        <p>Capture tutor availability and the subjects they can teach.</p>

        {error && <div className="form-error">{error}</div>}

        <label className="field">
          <span>Email</span>
          <input type="email" value={email} readOnly />
        </label>

        <label className="field">
          <span>Name</span>
          <input
            type="text"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            placeholder="Tutor name"
            required
          />
        </label>

        <section className="subject-picker">
          <div>
            <span className="field-title">Availability</span>
            <p>Select every window this tutor can usually teach.</p>
          </div>

          <div className="chip-grid">
            {availabilityOptions.map((option) => (
              <button
                className={selectedAvailability.has(option) ? "level-button selected" : "level-button"}
                key={option}
                type="button"
                onClick={() => toggleAvailability(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </section>

        <section className="subject-picker">
          <div>
            <span className="field-title">Subjects</span>
            <p>Select every subject and level this tutor can teach.</p>
          </div>

          <div className="subject-list">
            {catalogueSubjects.map((subject) => (
              <article className="subject-row" key={subject.id}>
                <div>
                  <h2>{subject.name}</h2>
                </div>
                <div className="level-actions">
                  {subject.levels.map((level) => {
                    const selected = selectedSubjectKeys.has(`${subject.id}:${level}`);

                    return (
                      <button
                        className={selected ? "level-button selected" : "level-button"}
                        key={`${subject.id}:${level}`}
                        type="button"
                        onClick={() => toggleSubject(subject, level)}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        </section>

        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save tutor profile"}
        </button>
      </form>
    </div>
  );
}
