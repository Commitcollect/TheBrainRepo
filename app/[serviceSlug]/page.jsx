"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Breadcrumb from "@/components/layout/Breadcrumb";
import PageHeader from "@/components/layout/PageHeader";
import SubjectCard from "@/components/cards/SubjectCard";
import LevelModal from "@/components/ui/LevelModal";
import { getServiceBySlug, getSubjectsForService } from "@/lib/data";

export default function SubjectsPage() {
  const { serviceSlug } = useParams();
  const router = useRouter();
  const [selectedSubject, setSelectedSubject] = useState(null);

  const service = getServiceBySlug(serviceSlug);
  if (!service) return null;

  const subjects = getSubjectsForService(service.id);

  const crumbs = [
    { label: "Services", href: "/" },
    { label: service.title },
  ];

  function handleLevelSelect(level) {
    if (service.type === "resource") {
      // Go to resource purchase page
      router.push(`/${serviceSlug}/${selectedSubject.slug}/purchase?level=${level}`);
    } else {
      // Go to tutors listing
      router.push(`/${serviceSlug}/${selectedSubject.slug}?level=${level}`);
    }
    setSelectedSubject(null);
  }

  return (
    <div className="animate-in">
      <Breadcrumb crumbs={crumbs} />
      <PageHeader
        icon={service.icon}
        title={service.title}
        tagline={service.description}
        accentColor={service.color}
      />

      {/* Resource pricing preview */}
      {service.type === "resource" && (
        <div className="pricing-hint" style={{ borderColor: service.color + "33", background: service.color + "08" }}>
          <span style={{ color: service.color }}>🪙</span>
          <span>
            <strong>SL</strong> — {Object.values(service.pricing)[0].tokens} tokens &nbsp;·&nbsp;
            <strong>HL</strong> — {Object.values(service.pricing)[1].tokens} tokens
          </span>
          <span className="hint-note">1 token = A$1</span>
        </div>
      )}

      <section>
        <div className="section-label">
          {subjects.length} subject{subjects.length !== 1 ? "s" : ""} available
        </div>
        <div className="grid-subjects stagger">
          {subjects.map((subject) => (
            <SubjectCard
              key={subject.id}
              subject={subject}
              onSelect={setSelectedSubject}
              accentColor={service.color}
            />
          ))}
        </div>
      </section>

      {selectedSubject && (
        <LevelModal
          subject={selectedSubject}
          onSelect={handleLevelSelect}
          onClose={() => setSelectedSubject(null)}
        />
      )}

      <style jsx>{`
        .section-label {
          font-size: 0.8rem;
          font-weight: 700;
          color: var(--muted);
          text-transform: uppercase;
          letter-spacing: 0.1em;
          margin-bottom: 1rem;
        }
        .pricing-hint {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          padding: 0.75rem 1rem;
          border: 1px solid;
          border-radius: 10px;
          font-size: 0.875rem;
          color: var(--text-secondary);
          margin-bottom: 1.5rem;
          flex-wrap: wrap;
        }
        .hint-note {
          margin-left: auto;
          font-size: 0.75rem;
          color: var(--muted);
        }
      `}</style>
    </div>
  );
}
