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
    email: "isaaq@learnbridge.io",
    photo: "https://i.pravatar.cc/300?img=11",
    badge: "Top Rated",
    badgeStyle: { bg: "#FEF9C3", text: "#854D0E", border: "#FDE047" },
    rating: 4.9,
    reviews: 84,
    bio: "IB graduate with a 44/45. Specialises in Mathematics AA and Physics, with a focus on building strong problem-solving fundamentals for both SL and HL students.",
    speciality: "Math AA & Physics",
    subjects: ["Math AA (SL)", "Math AI (SL)", "Chemistry (SL)", "Physics (SL/HL)"],
    subjectIds: ["math-aa", "math-ai", "chemistry", "physics"],
    subjectLevels: {
      "math-aa": ["SL"],
      "math-ai": ["SL"],
      chemistry: ["SL"],
      physics: ["SL", "HL"],
    },
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 60,
    availability: generateSlots(),
  },
  {
    id: "t2",
    slug: "omar-chendeb",
    name: "Omar Chendeb",
    email: "omar@learnbridge.io",
    photo: "https://i.pravatar.cc/300?img=15",
    badge: "Top Rated",
    badgeStyle: { bg: "#FEF9C3", text: "#854D0E", border: "#FDE047" },
    rating: 4.9,
    reviews: 71,
    bio: "Passionate about making IB Math, Chemistry, and Physics approachable. Helps students improve with targeted exam technique and structured revision plans.",
    speciality: "Math, Chemistry & Physics",
    subjects: ["Math AA", "Math AI", "Chemistry (SL)", "Physics"],
    subjectIds: ["math-aa", "math-ai", "chemistry", "physics"],
    subjectLevels: {
      "math-aa": ["SL", "HL"],
      "math-ai": ["SL", "HL"],
      chemistry: ["SL"],
      physics: ["SL", "HL"],
    },
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 60,
    availability: generateSlots(),
  },
  {
    id: "t3",
    slug: "haseeb-arif",
    name: "Haseeb Arif",
    email: "haseeb@learnbridge.io",
    photo: "https://i.pravatar.cc/300?img=18",
    badge: "IA Specialist",
    badgeStyle: { bg: "#DCFCE7", text: "#166534", border: "#86EFAC" },
    rating: 4.8,
    reviews: 59,
    bio: "Former IB student turned tutor with deep expertise in Internal Assessments across all subjects. Has reviewed 100+ IAs with consistently strong predicted scores.",
    speciality: "IA, Math, Chemistry & Physics",
    subjects: ["Math AA", "Math AI", "Chemistry (SL)", "Physics"],
    subjectIds: ["math-aa", "math-ai", "chemistry", "physics"],
    subjectLevels: {
      "math-aa": ["SL", "HL"],
      "math-ai": ["SL", "HL"],
      chemistry: ["SL"],
      physics: ["SL", "HL"],
    },
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 55,
    availability: generateSlots(),
  },
  {
    id: "t4",
    slug: "ayaan-mohammed",
    name: "Ayaan Mohammed",
    email: "ayaan@learnbridge.io",
    photo: "https://i.pravatar.cc/300?img=22",
    badge: null,
    badgeStyle: null,
    rating: 4.7,
    reviews: 38,
    bio: "Focused IB tutor for Biology and Chemistry at both levels, plus Math support at SL with a clear, syllabus-first approach.",
    speciality: "Biology, Chemistry & Math SL",
    subjects: ["Biology (SL/HL)", "Chemistry (SL/HL)", "Math AA (SL)", "Math AI (SL)"],
    subjectIds: ["biology", "chemistry", "math-aa", "math-ai"],
    subjectLevels: {
      biology: ["SL", "HL"],
      chemistry: ["SL", "HL"],
      "math-aa": ["SL"],
      "math-ai": ["SL"],
    },
    serviceIds: ["s1", "s2", "s3"],
    hourlyTokens: 55,
    availability: generateSlots(),
  },
  {
    id: "t5",
    slug: "hadi-nahlawi",
    name: "Hadi Nahlawi",
    email: "hadi@learnbridge.io",
    photo: "https://i.pravatar.cc/300?img=27",
    badge: null,
    badgeStyle: null,
    rating: 4.8,
    reviews: 47,
    bio: "Specialises in Math and Chemistry at SL and Physics at both levels. Known for breaking down complex topics into clear, memorable frameworks.",
    speciality: "Math SL, Chemistry SL & Physics",
    subjects: ["Math AA (SL)", "Math AI (SL)", "Chemistry (SL)", "Physics (SL/HL)"],
    subjectIds: ["math-aa", "math-ai", "chemistry", "physics"],
    subjectLevels: {
      "math-aa": ["SL"],
      "math-ai": ["SL"],
      chemistry: ["SL"],
      physics: ["SL", "HL"],
    },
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

export function getTutorsForSubject(subjectId, serviceId, level = "SL") {
  return tutors.filter((tutor) => {
    const servesService = tutor.serviceIds.includes(serviceId);
    const hasSubject = tutor.subjectIds.includes(subjectId);
    if (!servesService || !hasSubject) return false;

    if (!tutor.subjectLevels || !tutor.subjectLevels[subjectId]) {
      return true;
    }
    return tutor.subjectLevels[subjectId].includes(level);
  });
}

export function getTutorSubjectsForLevel(tutor, level = "SL") {
  if (!tutor) return [];
  const levelFilteredSubjectIds = tutor.subjectIds.filter((subjectId) => {
    if (!tutor.subjectLevels || !tutor.subjectLevels[subjectId]) return true;
    return tutor.subjectLevels[subjectId].includes(level);
  });

  return levelFilteredSubjectIds.map((subjectId) => {
    const subject = subjects.find((s) => s.id === subjectId);
    if (!subject) return subjectId;
    return `${subject.title} (${level})`;
  });
}
