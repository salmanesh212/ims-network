import { z } from "zod";

// Validation for the professional profile (Milestone 1). Pure; unit-tested.

const MAX_YEAR = new Date().getUTCFullYear() + 10;

const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : v),
    z.union([z.string().max(max), z.null(), z.undefined()]))
    .transform((v) => (typeof v === "string" && v.length > 0 ? v : null));

const optionalLongText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : v), z.union([z.string().max(max), z.null(), z.undefined()]))
    .transform((v) => (typeof v === "string" && v.length > 0 ? v : null));

const optionalInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? null : typeof v === "string" ? Number(v) : v),
    z.union([z.number().int().min(min).max(max), z.null()]));

const checkbox = z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean());

export const httpsUrl = z.string().trim().max(300).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.includes(".");
  } catch {
    return false;
  }
}, "Use a full https:// address.");

export const professionalSettingsSchema = z.object({
  headline: optionalText(120),
  academicStatus: z.preprocess((v) => (v === "" ? null : v), z.enum(["STUDENT", "GRADUATE"]).nullable()),
  enrollmentYear: optionalInt(1950, MAX_YEAR),
  cohortId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()),
  industry: optionalText(80),
  professionalStatus: z.preprocess((v) => (v === "" ? null : v),
    z.enum(["EMPLOYED", "SELF_EMPLOYED", "SEEKING", "STUDYING", "OTHER"]).nullable()),
  countryCode: z.preprocess((v) => (v === "" || v == null ? null : String(v).trim().toUpperCase()),
    z.string().regex(/^[A-Z]{2}$/).nullable()),
  openToInternship: checkbox,
  openToPfe: checkbox,
  openToEmployment: checkbox,
  openToCollaboration: checkbox,
  profileVisibility: z.enum(["MEMBERS", "CONNECTIONS", "HIDDEN"]),
  contactVisibility: z.enum(["MEMBERS", "CONNECTIONS", "PRIVATE"]),
  messagePermission: z.enum(["MEMBERS", "CONNECTIONS"]),
}).strict();
export type ProfessionalSettingsInput = z.infer<typeof professionalSettingsSchema>;

export const profileEntrySchema = z.object({
  id: z.preprocess((v) => (v === "" ? undefined : v), z.string().max(64).optional()),
  kind: z.enum(["JOB", "INTERNSHIP", "PFE", "EDUCATION", "PROJECT", "CERTIFICATION"]),
  title: z.string().trim().min(1).max(120),
  organization: optionalText(120),
  location: optionalText(120),
  startYear: optionalInt(1950, MAX_YEAR),
  startMonth: optionalInt(1, 12),
  endYear: optionalInt(1950, MAX_YEAR),
  endMonth: optionalInt(1, 12),
  isCurrent: checkbox,
  description: optionalLongText(2000),
  url: z.preprocess((v) => (v === "" ? null : v), httpsUrl.nullable()),
}).strict().superRefine((value, ctx) => {
  if (value.isCurrent && (value.endYear !== null || value.endMonth !== null)) {
    ctx.addIssue({ code: "custom", path: ["endYear"], message: "A current entry has no end date." });
  }
  if (value.startYear !== null && value.endYear !== null) {
    const start = value.startYear * 12 + (value.startMonth ?? 1);
    const end = value.endYear * 12 + (value.endMonth ?? 12);
    if (end < start) ctx.addIssue({ code: "custom", path: ["endYear"], message: "The end date is before the start date." });
  }
});
export type ProfileEntryInput = z.infer<typeof profileEntrySchema>;
export const MAX_ENTRIES_PER_KIND = 20;

export function normalizeSkillKey(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

/** Comma-separated list → unique, trimmed skill names (max 30, 40 chars each). */
export const skillListSchema = z.string().max(1500).transform((raw, ctx) => {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const part of raw.split(",")) {
    const name = part.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (!name) continue;
    if (name.length > 40) {
      ctx.addIssue({ code: "custom", message: `Skill "${name.slice(0, 20)}…" is longer than 40 characters.` });
      return z.NEVER;
    }
    const key = normalizeSkillKey(name);
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  if (names.length > 30) {
    ctx.addIssue({ code: "custom", message: "Use at most 30 skills." });
    return z.NEVER;
  }
  return names;
});

const LINK_HOSTS: Record<"LINKEDIN" | "GITHUB", RegExp> = {
  LINKEDIN: /(^|\.)linkedin\.com$/i,
  GITHUB: /^github\.com$/i,
};

export const profileLinksSchema = z.object({
  LINKEDIN: z.preprocess((v) => (v === "" ? null : v), httpsUrl.nullable()),
  GITHUB: z.preprocess((v) => (v === "" ? null : v), httpsUrl.nullable()),
  PORTFOLIO: z.preprocess((v) => (v === "" ? null : v), httpsUrl.nullable()),
}).strict().superRefine((links, ctx) => {
  for (const kind of ["LINKEDIN", "GITHUB"] as const) {
    const value = links[kind];
    if (value && !LINK_HOSTS[kind].test(new URL(value).hostname)) {
      ctx.addIssue({ code: "custom", path: [kind], message: `Use a ${kind === "LINKEDIN" ? "linkedin.com" : "github.com"} address.` });
    }
  }
});

export const languageSchema = z.object({
  language: z.string().trim().min(2).max(40),
  level: z.enum(["BASIC", "INTERMEDIATE", "FLUENT", "NATIVE"]),
}).strict();

export const verificationRequestSchema = z.object({
  claimedStatus: z.enum(["STUDENT", "GRADUATE"]),
  claimedCohortId: z.preprocess((v) => (v === "" ? null : v), z.string().max(64).nullable()),
  evidence: z.string().trim().min(10).max(1000),
}).strict();

export const cohortSchema = z.object({
  label: z.string().trim().min(2).max(60),
  enrollmentYear: optionalInt(1950, 2100),
  graduationYear: optionalInt(1950, 2100),
}).strict().refine((c) => c.enrollmentYear === null || c.graduationYear === null || c.graduationYear >= c.enrollmentYear,
  { message: "Graduation year must not be before enrollment year.", path: ["graduationYear"] });
