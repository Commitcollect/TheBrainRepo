"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getCatalogueSubjects, getStudentProfile, updateStudentProfile } from "@/lib/api";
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
  const [displayName, setDisplayName] = useState("");
  const [school, setSchool] = useState("");
  const [yearLevel, setYearLevel] = useState("");
  const [catalogueSubjects, setCatalogueSubjects] = useState([]);
  const [selectedSubjects, setSelectedSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const selectedKeys = useMemo(
    () => new Set(selectedSubjects.map((subject) => `${subject.subjectId}:${subject.level}`)),
    [selectedSubjects]
  );

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const user = await getUser();
      if (!user) {
        router.replace("/auth/login");
        return;
      }

      const [profile, subjects] = await Promise.all([
        getStudentProfile(),
        getCatalogueSubjects(),
      ]);

      if (cancelled) {
        return;
      }

      setEmail(profile?.email || user.email || "");
      setDisplayName(profile?.displayName || "");
      setSchool(profile?.school || "");
      setYearLevel(profile?.yearLevel || "");
      setSelectedSubjects(Array.isArray(profile?.subjects) ? profile.subjects : []);
      setCatalogueSubjects(Array.isArray(subjects) ? subjects : []);
      setLoading(false);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [router]);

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

    if (selectedSubjects.length === 0) {
      setError("Select at least one subject.");
      setSaving(false);
      return;
    }

    try {
      const profile = await updateStudentProfile({
        displayName,
        school,
        yearLevel,
        subjects: selectedSubjects,
      });

      if (!profile) {
        router.replace("/auth/login");
        return;
      }

      router.replace("/profile");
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
      <form className="auth-panel onboarding-panel wide-panel" onSubmit={handleSubmit}>
        <span className="eyebrow">Student details</span>
        <h1>Tell us about you.</h1>
        <p>Choose the subjects and levels you want support with.</p>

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
            placeholder="Your name"
            required
          />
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

        <section className="subject-picker">
          <div>
            <span className="field-title">Subjects</span>
            <p>Select every subject and level you are interested in.</p>
          </div>

          <div className="subject-list">
            {catalogueSubjects.map((subject) => (
              <article className="subject-row" key={subject.id}>
                <div>
                  <h2>{subject.name}</h2>
                </div>
                <div className="level-actions">
                  {subject.levels.map((level) => {
                    const selected = selectedKeys.has(`${subject.id}:${level}`);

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
          {saving ? "Saving..." : "Save details"}
        </button>
      </form>
    </div>
  );
}
