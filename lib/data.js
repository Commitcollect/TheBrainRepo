// ─────────────────────────────────────────────────────────────
//  IB TUTORING PLATFORM — CORE DATA
//  type: "tutor" = needs tutor booking flow
//  type: "resource" = shows resource purchase page instead
// ─────────────────────────────────────────────────────────────

export const services = [
  // ── Tutor services ─────────────────────────────────────────
  {
    id: "s1",
    slug: "one-on-one",
    title: "1-on-1 Tutoring",
    tagline: "Personalised IB support",
    icon: "🎯",
    color: "#1B4FD8",
    type: "tutor",
    description: "Private one-on-one sessions tailored to your exact syllabus, pace, and learning style.",
    subjectIds: ["math-aa", "math-ai", "physics", "chemistry", "biology"],
  },
  {
    id: "s2",
    slug: "group-sessions",
    title: "Group Sessions",
    tagline: "Learn together, grow faster",
    icon: "👥",
    color: "#7C3AED",
    type: "tutor",
    description: "Small group sessions (2–5 students) covering IB content collaboratively at a lower price point.",
    subjectIds: ["math-aa", "math-ai", "physics", "chemistry", "biology"],
  },
  {
    id: "s3",
    slug: "ia-feedback",
    title: "IA Feedback",
    tagline: "Maximise your Internal Assessment",
    icon: "📄",
    color: "#0D9488",
    type: "tutor",
    description: "Detailed written and live feedback on your Internal Assessment drafts from experienced IB tutors.",
    subjectIds: ["math-aa", "math-ai", "physics", "chemistry", "biology"],
  },

  // ── Resource services ───────────────────────────────────────
  {
    id: "s4",
    slug: "past-paper-videos",
    title: "Past Paper Videos",
    tagline: "Walk through real exam questions",
    icon: "🎬",
    color: "#DC2626",
    type: "resource",
    description: "Step-by-step video walkthroughs of IB past paper questions — understand exactly how to score full marks.",
    subjectIds: ["math-aa", "math-ai", "physics", "chemistry", "biology"],
    pricing: {
      SL: { tokens: 15, label: "SL Full Access", description: "All SL past paper videos for this subject" },
      HL: { tokens: 20, label: "HL Full Access", description: "All SL + HL past paper videos for this subject" },
    },
  },
  {
    id: "s5",
    slug: "content-videos",
    title: "Content Videos",
    tagline: "Master every topic on the syllabus",
    icon: "📹",
    color: "#EA580C",
    type: "resource",
    description: "Clear, concise video lessons covering every topic in the IB syllabus — explained by high-scoring IB graduates.",
    subjectIds: ["math-aa", "math-ai", "physics", "chemistry", "biology"],
    pricing: {
      SL: { tokens: 15, label: "SL Full Access", description: "All SL syllabus content videos" },
      HL: { tokens: 20, label: "HL Full Access", description: "All SL + HL syllabus content videos" },
    },
  },
  {
    id: "s6",
    slug: "notes-and-sheets",
    title: "Notes & Revision Sheets",
    tagline: "Everything you need on one page",
    icon: "📋",
    color: "#059669",
    type: "resource",
    description: "Concise, exam-focused notes and revision sheets covering every topic — perfect for last-minute revision.",
    subjectIds: ["math-aa", "math-ai", "physics", "chemistry", "biology"],
    pricing: {
      SL: { tokens: 8, label: "SL Notes Pack", description: "Complete SL notes and revision sheets" },
      HL: { tokens: 12, label: "HL Notes Pack", description: "Complete SL + HL notes and revision sheets" },
    },
  },
];

export const subjects = [
  {
    id: "math-aa",
    slug: "math-aa",
    title: "Math AA",
    fullTitle: "Mathematics: Analysis & Approaches",
    icon: "∑",
    serviceIds: ["s1", "s2", "s3", "s4", "s5", "s6"],
  },
  {
    id: "math-ai",
    slug: "math-ai",
    title: "Math AI",
    fullTitle: "Mathematics: Applications & Interpretation",
    icon: "📊",
    serviceIds: ["s1", "s2", "s3", "s4", "s5", "s6"],
  },
  {
    id: "physics",
    slug: "physics",
    title: "Physics",
    fullTitle: "Physics",
    icon: "⚡",
    serviceIds: ["s1", "s2", "s3", "s4", "s5", "s6"],
  },
  {
    id: "chemistry",
    slug: "chemistry",
    title: "Chemistry",
    fullTitle: "Chemistry",
    icon: "⚗️",
    serviceIds: ["s1", "s2", "s3", "s4", "s5", "s6"],
  },
  {
    id: "biology",
    slug: "biology",
    title: "Biology",
    fullTitle: "Biology",
    icon: "🧬",
    serviceIds: ["s1", "s2", "s3", "s4", "s5", "s6"],
  },
];

function generateSlots() {
  const today = new Date();
  const slots = {};
  for (let d = 1; d <= 14; d++) {
    const date = new Date(today);
    date.setDate(today.getDate() + d);
    if (date.getDay() === 0) continue;
    const key = date.toISOString().split("T")[0];
    const times = ["09:00","10:00","11:00","13:00","14:00","15:00","16:00","17:00"];
    slots[key] = times.filter(() => Math.random() > 0.3);
  }
  return slots;
}

export const tutors = [
  {
    id: "t1",
    slug: "isaaq-koch",
    name: "Isaaq Koch",
    photo: "https://i.pravatar.cc/300?img=11",
    badge: "Top Rated",
    badgeStyle: { bg: "#FEF9C3", text: "#854D0E", border: "#FDE047" },
    rating: 4.9,
    reviews: 84,
    bio: "IB graduate with a 44/45. Specialises in Mathematics AA and Physics, with a focus on building strong problem-solving fundamentals for both SL and HL students.",
    speciality: "Math AA & Physics",
    subjects: ["Math AA", "Physics"],
    subjectIds: ["math-aa", "physics"],
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 60,
    availability: generateSlots(),
  },
  {
    id: "t2",
    slug: "omar-chendeb",
    name: "Omar Chendeb",
    photo: "https://i.pravatar.cc/300?img=15",
    badge: "Top Rated",
    badgeStyle: { bg: "#FEF9C3", text: "#854D0E", border: "#FDE047" },
    rating: 4.9,
    reviews: 71,
    bio: "Passionate about making IB Chemistry and Biology approachable. Helped over 70 students improve by at least one grade boundary through targeted exam technique.",
    speciality: "Chemistry & Biology",
    subjects: ["Chemistry", "Biology"],
    subjectIds: ["chemistry", "biology"],
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 60,
    availability: generateSlots(),
  },
  {
    id: "t3",
    slug: "haseeb-arif",
    name: "Haseeb Arif",
    photo: "https://i.pravatar.cc/300?img=18",
    badge: "IA Specialist",
    badgeStyle: { bg: "#DCFCE7", text: "#166534", border: "#86EFAC" },
    rating: 4.8,
    reviews: 59,
    bio: "Former IB student turned tutor with deep expertise in Internal Assessments across all subjects. Has reviewed 100+ IAs with consistently strong predicted scores.",
    speciality: "IA & Math AI",
    subjects: ["Math AI", "Math AA", "Physics"],
    subjectIds: ["math-ai", "math-aa", "physics"],
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 55,
    availability: generateSlots(),
  },
  {
    id: "t4",
    slug: "ayaan-mohammed",
    name: "Ayaan Mohammed",
    photo: "https://i.pravatar.cc/300?img=22",
    badge: null,
    badgeStyle: null,
    rating: 4.7,
    reviews: 38,
    bio: "Scored 7s in HL Physics, HL Chemistry, and HL Math AA. Brings a structured, syllabus-focused approach that helps students understand exactly what examiners are looking for.",
    speciality: "Sciences & Math",
    subjects: ["Physics", "Chemistry", "Math AA"],
    subjectIds: ["physics", "chemistry", "math-aa"],
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 55,
    availability: generateSlots(),
  },
  {
    id: "t5",
    slug: "hadi-nahlawi",
    name: "Hadi Nahlawi",
    photo: "https://i.pravatar.cc/300?img=27",
    badge: null,
    badgeStyle: null,
    rating: 4.8,
    reviews: 47,
    bio: "Specialises in Math AI and Biology. Known for breaking down complex topics into clear, memorable frameworks that work under exam pressure for both SL and HL.",
    speciality: "Math AI & Biology",
    subjects: ["Math AI", "Biology", "Chemistry"],
    subjectIds: ["math-ai", "biology", "chemistry"],
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 55,
    availability: generateSlots(),
  },
];

// ─── Helpers ──────────────────────────────────────────────────

export function getServiceBySlug(slug) {
  return services.find((s) => s.slug === slug) ?? null;
}

export function getSubjectBySlug(slug) {
  return subjects.find((s) => s.slug === slug) ?? null;
}

export function getTutorBySlug(slug) {
  return tutors.find((t) => t.slug === slug) ?? null;
}

export function getSubjectsForService(serviceId) {
  const svc = services.find((s) => s.id === serviceId);
  if (!svc) return [];
  return subjects.filter((sub) => svc.subjectIds.includes(sub.id));
}

export function getTutorsForSubject(subjectId, serviceId) {
  return tutors;
}
