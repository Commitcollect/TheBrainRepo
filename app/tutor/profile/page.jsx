"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getTutorProfile } from "@/lib/api";
import { getUser } from "@/lib/auth";

export default function TutorProfilePage() {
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

      const nextProfile = await getTutorProfile();
      if (cancelled) {
        return;
      }

      if (nextProfile && !nextProfile.isComplete) {
        router.replace("/tutor/onboarding");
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
    </section>
  );
}
