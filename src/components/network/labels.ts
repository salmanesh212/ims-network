// Display labels for the professional network. English, like the rest of the app (decision D3 pending).

export const ENTRY_KIND_LABELS: Record<string, string> = {
  JOB: "Experience", INTERNSHIP: "Internship", PFE: "PFE (final-year project)",
  EDUCATION: "Education", PROJECT: "Project", CERTIFICATION: "Certification",
};

export const ENTRY_SECTIONS: { title: string; kinds: string[] }[] = [
  { title: "Experience", kinds: ["JOB", "INTERNSHIP", "PFE"] },
  { title: "Education", kinds: ["EDUCATION"] },
  { title: "Projects", kinds: ["PROJECT"] },
  { title: "Certifications", kinds: ["CERTIFICATION"] },
];

export const PROFESSIONAL_STATUS_LABELS: Record<string, string> = {
  EMPLOYED: "Employed", SELF_EMPLOYED: "Self-employed / founder", SEEKING: "Looking for opportunities", STUDYING: "Studying", OTHER: "Other",
};

export const ACADEMIC_STATUS_LABELS: Record<string, string> = { STUDENT: "Current IMS student", GRADUATE: "IMS graduate" };

export const LANGUAGE_LEVEL_LABELS: Record<string, string> = { BASIC: "Basic", INTERMEDIATE: "Intermediate", FLUENT: "Fluent", NATIVE: "Native" };

export const LINK_LABELS: Record<string, string> = { LINKEDIN: "LinkedIn", GITHUB: "GitHub", PORTFOLIO: "Portfolio", OTHER: "Website" };

export const VISIBILITY_LABELS: Record<string, string> = {
  MEMBERS: "All approved members", CONNECTIONS: "My connections only", HIDDEN: "Only me (hidden from the directory)", PRIVATE: "Only me",
};

export const MENTORSHIP_LABELS: Record<string, string> = { open: "Open to mentor", seeking: "Seeking a mentor", unavailable: "Not available for mentorship" };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatPeriod(e: { startYear: number | null; startMonth: number | null; endYear: number | null; endMonth: number | null; isCurrent: boolean }) {
  const part = (y: number | null, m: number | null) => (y ? `${m ? MONTHS[m - 1] + " " : ""}${y}` : "");
  const start = part(e.startYear, e.startMonth);
  const end = e.isCurrent ? "Present" : part(e.endYear, e.endMonth);
  return [start, end].filter(Boolean).join(" – ");
}

export function isVerified(status: string) {
  return status === "VERIFIED_STUDENT" || status === "VERIFIED_GRADUATE";
}
