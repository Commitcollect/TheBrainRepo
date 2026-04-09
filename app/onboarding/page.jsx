"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { getUser, updateProfile } from "@/lib/auth";
import { subjects } from "@/lib/data";

const STEPS = ["welcome", "subjects", "done"];

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [step, setStep] = useState("welcome");
  const [selections, setSelections] = useState({});
  // selections shape: { "math-aa": "SL", "physics": "HL", ... }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getUser().then((u) => {
      if (!u) router.push("/auth/login");
      else setUser(u);
    });
  }, []);

  function toggleSubject(subjectId) {
    setSelections((prev) => {
      if (prev[subjectId]) {
        const next = { ...prev };
        delete next[subjectId];
        return next;
      }
      return { ...prev, [subjectId]: "SL" };
    });
  }

  function setLevel(subjectId, level) {
    setSelections((prev) => ({ ...prev, [subjectId]: level }));
  }

  async function handleFinish() {
    setSaving(true);
    const subjectSelections = Object.entries(selections).map(([id, level]) => ({
      subjectId: id,
      level,
    }));
    await updateProfile(user.id, {
      full_name: user.user_metadata?.full_name ?? "",
      subjects: subjectSelections,
      token_balance: 0,
      onboarding_complete: true,
    });
    router.push("/dashboard");
  }

  const selectedCount = Object.keys(selections).length;

  if (!user) return null;

  return (
    <div className="onboarding-page">
      <div className="onboarding-card">

        {step === "welcome" && (
          <div className="step animate-in">
            <div className="step-icon">👋</div>
            <h1 className="step-title">
              Welcome{user.user_metadata?.full_name ? `, ${user.user_metadata.full_name.split(" ")[0]}` : ""}!
            </h1>
            <p className="step-sub">
              Let&apos;s set up your profile. We&apos;ll ask which IB subjects you&apos;re
              studying so we can personalise your experience.
            </p>
            <button className="primary-btn" onClick={() => setStep("subjects")}>
              Get Started →
            </button>
          </div>
        )}

        {step === "subjects" && (
          <div className="step animate-in">
            <div className="step-progress">Step 1 of 1</div>
            <h2 className="step-title">Your IB Subjects</h2>
            <p className="step-sub">
              Select the subjects you&apos;re studying and choose your level for each.
            </p>

            <div className="subjects-list">
              {subjects.map((subject) => {
                const selected = subject.id in selections;
                const level = selections[subject.id];
                return (
                  <div
                    key={subject.id}
                    className={`subject-row ${selected ? "selected" : ""}`}
                  >
                    <button
                      className="subject-toggle"
                      onClick={() => toggleSubject(subject.id)}
                    >
                      <span className="subject-icon-wrap">{subject.icon}</span>
                      <div className="subject-info">
                        <span className="subject-name">{subject.title}</span>
                        <span className="subject-full">{subject.fullTitle}</span>
                      </div>
                      <div className={`checkbox ${selected ? "checked" : ""}`}>
                        {selected && "✓"}
                      </div>
                    </button>

                    {selected && (
                      <div className="level-picker">
                        <button
                          className={`level-opt ${level === "SL" ? "active-sl" : ""}`}
                          onClick={() => setLevel(subject.id, "SL")}
                        >
                          SL
                        </button>
                        <button
                          className={`level-opt ${level === "HL" ? "active-hl" : ""}`}
                          onClick={() => setLevel(subject.id, "HL")}
                        >
                          HL
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="bottom-row">
              <span className="selection-count">
                {selectedCount === 0
                  ? "No subjects selected"
                  : `${selectedCount} subject${selectedCount !== 1 ? "s" : ""} selected`}
              </span>
              <button
                className="primary-btn"
                onClick={handleFinish}
                disabled={saving}
              >
                {saving ? "Saving..." : "Finish Setup →"}
              </button>
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        .onboarding-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          background: var(--bg);
        }
        .onboarding-card {
          background: var(--card-bg);
          border: 1px solid var(--border);
          border-radius: 20px;
          padding: 2.5rem;
          width: 100%;
          max-width: 500px;
        }
        .step { display: flex; flex-direction: column; gap: 1rem; }
        .step-icon { font-size: 2.5rem; }
        .step-progress {
          font-size: 0.75rem;
          font-weight: 700;
          color: #1B4FD8;
          text-transform: uppercase;
          letter-spacing: 0.1em;
        }
        .step-title {
          font-family: var(--font-display);
          font-size: 1.7rem;
          font-weight: 700;
          color: var(--text-primary);
          letter-spacing: -0.03em;
          margin: 0;
        }
        .step-sub {
          font-size: 0.9rem;
          color: var(--text-secondary);
          line-height: 1.6;
          margin: 0;
        }
        .subjects-list {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          margin: 0.5rem 0;
        }
        .subject-row {
          border: 1px solid var(--border);
          border-radius: 12px;
          overflow: hidden;
          transition: border-color 0.15s;
        }
        .subject-row.selected { border-color: #1B4FD8; }
        .subject-toggle {
          width: 100%;
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.85rem 1rem;
          background: none;
          border: none;
          cursor: pointer;
          text-align: left;
          font-family: inherit;
          transition: background 0.12s;
        }
        .subject-toggle:hover { background: var(--tag-bg); }
        .subject-icon-wrap {
          font-size: 1.2rem;
          width: 2rem;
          height: 2rem;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(27,79,216,0.08);
          border-radius: 7px;
          flex-shrink: 0;
        }
        .subject-info { flex: 1; text-align: left; }
        .subject-name {
          display: block;
          font-size: 0.9rem;
          font-weight: 600;
          color: var(--text-primary);
        }
        .subject-full {
          display: block;
          font-size: 0.75rem;
          color: var(--text-secondary);
          margin-top: 1px;
        }
        .checkbox {
          width: 20px;
          height: 20px;
          border: 1.5px solid var(--border);
          border-radius: 5px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.7rem;
          font-weight: 700;
          color: white;
          flex-shrink: 0;
          transition: all 0.15s;
        }
        .checkbox.checked {
          background: #1B4FD8;
          border-color: #1B4FD8;
        }
        .level-picker {
          display: flex;
          border-top: 1px solid rgba(27,79,216,0.15);
          background: rgba(27,79,216,0.03);
        }
        .level-opt {
          flex: 1;
          padding: 0.5rem;
          border: none;
          background: none;
          font-size: 0.82rem;
          font-weight: 700;
          cursor: pointer;
          color: var(--text-secondary);
          font-family: inherit;
          transition: all 0.12s;
          letter-spacing: 0.05em;
        }
        .level-opt:hover { background: var(--tag-bg); }
        .level-opt.active-sl { color: #1B4FD8; background: rgba(27,79,216,0.08); }
        .level-opt.active-hl { color: #7C3AED; background: rgba(124,58,237,0.08); }
        .bottom-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 0.75rem;
          padding-top: 0.5rem;
        }
        .selection-count {
          font-size: 0.82rem;
          color: var(--muted);
          font-weight: 500;
        }
        .primary-btn {
          padding: 0.75rem 1.5rem;
          background: #1B4FD8;
          color: white;
          border: none;
          border-radius: 10px;
          font-size: 0.9rem;
          font-weight: 700;
          cursor: pointer;
          font-family: inherit;
          transition: opacity 0.15s;
        }
        .primary-btn:hover { opacity: 0.88; }
        .primary-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-in { animation: fadeUp 0.3s ease; }
      `}</style>
    </div>
  );
}
