"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getStudentProfile } from "@/lib/api";
import { getUser } from "@/lib/auth";

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const user = await getUser();
      if (!user) {
        router.replace("/auth/login");
        return;
      }

      const nextProfile = await getStudentProfile();
      if (cancelled) {
        return;
      }

      if (nextProfile && !nextProfile.isComplete) {
        router.replace("/onboarding");
        return;
      }

      setProfile(nextProfile);
      setLoading(false);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [router]);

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
    </section>
  );
}
