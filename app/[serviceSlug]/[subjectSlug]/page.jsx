"use client";
import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Breadcrumb from "@/components/layout/Breadcrumb";
import PageHeader from "@/components/layout/PageHeader";
import TutorCard from "@/components/cards/TutorCard";
import SearchFilter from "@/components/ui/SearchFilter";
import {
  getServiceBySlug,
  getSubjectBySlug,
  getTutorsForSubject,
} from "@/lib/data";

export default function TutorsPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const { serviceSlug, subjectSlug } = params;
  const level = searchParams.get("level") ?? "SL"; // SL or HL

  const service = getServiceBySlug(serviceSlug);
  const subject = getSubjectBySlug(subjectSlug);

  if (!service || !subject) return null;

  const allTutors = getTutorsForSubject(subject.id, service.id, level);
  const [filteredTutors, setFilteredTutors] = useState(allTutors);
  useEffect(() => {
    setFilteredTutors(allTutors);
  }, [allTutors]);

  const crumbs = [
    { label: "Services", href: "/" },
    { label: service.title, href: `/${serviceSlug}` },
    { label: subject.title },
  ];

  const levelColor = level === "HL" ? "#7C3AED" : "#1B4FD8";

  return (
    <div className="animate-in">
      <Breadcrumb crumbs={crumbs} />

      <div className="title-row">
        <PageHeader
          icon={subject.icon}
          title={subject.title}
          tagline={`${subject.fullTitle} — showing tutors for ${level}`}
          accentColor={service.color}
        />
        <a href={`/${serviceSlug}`} className="change-level" style={{ borderColor: levelColor, color: levelColor }}>
          <span className="level-pill" style={{ background: levelColor }}>{level}</span>
          Change level
        </a>
      </div>

      <SearchFilter tutors={allTutors} onFilter={setFilteredTutors} />

      {filteredTutors.length === 0 ? (
        <div className="empty-state">
          <p>No tutors match your search. Try adjusting your filters.</p>
        </div>
      ) : (
        <>
          <div className="result-count">
            {filteredTutors.length} tutor{filteredTutors.length !== 1 ? "s" : ""} available for {subject.title} {level}
          </div>
          <div className="grid-3 stagger">
            {filteredTutors.map((tutor) => (
              <TutorCard
                key={tutor.id}
                tutor={tutor}
                serviceSlug={serviceSlug}
                subjectSlug={subjectSlug}
                level={level}
              />
            ))}
          </div>
        </>
      )}

      <style jsx>{`
        .title-row {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 1rem;
        }
        .change-level {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.5rem 1rem;
          border: 1px solid;
          border-radius: 999px;
          font-size: 0.8rem;
          font-weight: 600;
          text-decoration: none;
          margin-top: 2.5rem;
          transition: opacity 0.15s;
          white-space: nowrap;
        }
        .change-level:hover { opacity: 0.7; }
        .level-pill {
          color: white;
          font-size: 0.7rem;
          font-weight: 800;
          padding: 0.15rem 0.5rem;
          border-radius: 999px;
          letter-spacing: 0.05em;
        }
      `}</style>
    </div>
  );
}
