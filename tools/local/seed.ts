// Seeds the LOCAL Docker database with test accounts and sample alumni profiles.
// Idempotent: existing emails are left untouched. Usage: npm run local:seed
// Credentials are written to .local-credentials.txt (git-ignored), never printed.
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { hashPassword } from "better-auth/crypto";

import { normalizeProfileText, normalizeSearchText } from "../../src/server/profile/normalize";
import { localSql } from "./local-db";

const CREDENTIALS_FILE = ".local-credentials.txt";
const LEGACY_FILE = ".local-admin.txt";

type Role = "ADMIN" | "MEMBER";
type Status = "ACTIVE" | "PENDING_APPROVAL";
type SeedMember = {
  email: string; name: string; role: Role; status: Status; password: "admin" | "member";
  profile?: { program: string; year: number; jobTitle: string; company: string; location: string; skills: string; mentorship: "open" | "seeking" | "unavailable"; bio: string };
};

const members: SeedMember[] = [
  { email: "admin@ims.local", name: "Local Admin", role: "ADMIN", status: "ACTIVE", password: "admin" },
  { email: "membre@ims.local", name: "Local Member", role: "MEMBER", status: "ACTIVE", password: "member" },
  { email: "salma.benali@ims.local", name: "Salma Benali", role: "MEMBER", status: "ACTIVE", password: "member",
    profile: { program: "IMS", year: 2023, jobTitle: "Data Scientist", company: "OCP Group", location: "Casablanca", skills: "Python, Machine Learning, SQL", mentorship: "open", bio: "Industrial data and predictive maintenance." } },
  { email: "youssef.amrani@ims.local", name: "Youssef Amrani", role: "MEMBER", status: "ACTIVE", password: "member",
    profile: { program: "IMS", year: 2021, jobTitle: "Software Engineer", company: "Capgemini", location: "Rabat", skills: "TypeScript, React, Node.js", mentorship: "open", bio: "Web platforms for manufacturing clients." } },
  { email: "imane.tazi@ims.local", name: "Imane Tazi", role: "MEMBER", status: "ACTIVE", password: "member",
    profile: { program: "IMS", year: 2024, jobTitle: "Cybersecurity Analyst", company: "Orange Business", location: "Casablanca", skills: "SOC, SIEM, Network security", mentorship: "unavailable", bio: "Security operations and incident response." } },
  { email: "omar.idrissi@ims.local", name: "Omar Idrissi", role: "MEMBER", status: "ACTIVE", password: "member",
    profile: { program: "IMS", year: 2019, jobTitle: "Production Systems Manager", company: "Renault Group", location: "Tanger", skills: "Lean, MES, Industrial automation", mentorship: "open", bio: "Ten years in automotive production systems." } },
  { email: "nora.elfassi@ims.local", name: "Nora El Fassi", role: "MEMBER", status: "ACTIVE", password: "member",
    profile: { program: "IMS", year: 2025, jobTitle: "Digital Transformation Consultant", company: "Deloitte", location: "Casablanca", skills: "ERP, Process mining, Power BI", mentorship: "seeking", bio: "Helping industrial companies digitize their operations." } },
  { email: "karim.berrada@ims.local", name: "Karim Berrada", role: "MEMBER", status: "ACTIVE", password: "member",
    profile: { program: "IMS", year: 2022, jobTitle: "Founder", company: "TexLab", location: "Fès", skills: "Entrepreneurship, Product, Textile innovation", mentorship: "open", bio: "Building tools for textile SMEs." } },
  { email: "pending@ims.local", name: "Pending Applicant", role: "MEMBER", status: "PENDING_APPROVAL", password: "member" },
];

function readPasswords(): { admin: string; member: string } {
  const parse = (file: string) => {
    if (!existsSync(file)) return null;
    const text = readFileSync(file, "utf8");
    const find = (email: string) => text.split(/\r?\n/).reduce<string | null>((found, line, i, lines) =>
      found ?? (line.trim() === `email: ${email}` ? (lines[i + 1] ?? "").replace(/^password:\s*/, "").trim() || null : null), null);
    const admin = find("admin@ims.local");
    const member = find("membre@ims.local");
    return admin && member ? { admin, member } : null;
  };
  const generated = () => `Ims-${randomBytes(9).toString("base64url")}-9a`;
  const passwords = parse(CREDENTIALS_FILE) ?? parse(LEGACY_FILE) ?? { admin: generated(), member: generated() };
  writeFileSync(CREDENTIALS_FILE, [
    "Local test accounts (local Docker database only; never reuse elsewhere)",
    "", "email: admin@ims.local", `password: ${passwords.admin}`,
    "", "email: membre@ims.local", `password: ${passwords.member}`,
    "", "All other *@ims.local seed accounts use the membre@ims.local password.", "",
  ].join("\n"));
  return passwords;
}

async function main() {
  const sql = localSql();
  const passwords = readPasswords();
  const hashes = { admin: await hashPassword(passwords.admin), member: await hashPassword(passwords.member) };
  let created = 0;

  for (const m of members) {
    const existing = await sql`SELECT id FROM "user" WHERE email = ${m.email}`;
    if (existing.length > 0) continue;
    const userId = randomUUID().replaceAll("-", "");
    const displayName = normalizeProfileText(m.name);
    const p = m.profile;
    await sql.transaction([
      sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
          VALUES (${userId}, ${m.name}, ${m.email}, false, now(), now())`,
      sql`INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at)
          VALUES (${randomUUID()}, ${userId}, 'credential', ${userId}, ${hashes[m.password]}, now(), now())`,
      sql`INSERT INTO application_user_state (user_id, status, role, approved_at, updated_at)
          VALUES (${userId}, ${m.status}, ${m.role}, ${m.status === "ACTIVE" ? new Date() : null}, now())`,
      sql`INSERT INTO profiles (user_id, display_name, display_name_search, program, program_search, graduation_year,
            bio, job_title, company, location, skills, mentorship)
          VALUES (${userId}, ${displayName}, ${normalizeSearchText(displayName)}, ${p?.program ?? null},
            ${p ? normalizeSearchText(p.program) : null}, ${p?.year ?? null}, ${p?.bio ?? null}, ${p?.jobTitle ?? null},
            ${p?.company ?? null}, ${p?.location ?? null}, ${p?.skills ?? null}, ${p?.mentorship ?? null})`,
    ]);
    created++;
  }
  await seedNetwork(sql);
  console.log(`LOCAL_SEED OK — ${created} account(s) created, ${members.length - created} already present. Credentials: ${CREDENTIALS_FILE}`);
}

main().catch((error: unknown) => {
  console.error("LOCAL_SEED FAILED:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

// Promotions, structured profiles, verifications, groups and connections (idempotent).
async function seedNetwork(sql: ReturnType<typeof localSql>) {
  const years = [2019, 2021, 2022, 2023, 2024, 2025];
  for (const year of years) {
    await sql`INSERT INTO "cohorts" ("id", "label", "label_key", "enrollment_year", "graduation_year")
      VALUES (${`cohort-ims-${year}`}, ${`IMS ${year}`}, ${`ims ${year}`}, ${year - 3}, ${year}) ON CONFLICT DO NOTHING`;
  }
  const id = async (email: string) => String((await sql`SELECT id FROM "user" WHERE email = ${email}`)[0].id);
  const details: Record<string, { headline: string; industry: string; status: string; open: [boolean, boolean, boolean, boolean]; academic: string }> = {
    "salma.benali@ims.local": { headline: "Data Scientist · Industrial AI", industry: "Data Science", status: "EMPLOYED", open: [false, false, false, true], academic: "GRADUATE" },
    "youssef.amrani@ims.local": { headline: "Software Engineer building manufacturing platforms", industry: "Software", status: "EMPLOYED", open: [false, false, true, true], academic: "GRADUATE" },
    "imane.tazi@ims.local": { headline: "Cybersecurity Analyst", industry: "Cybersecurity", status: "EMPLOYED", open: [false, false, false, false], academic: "GRADUATE" },
    "omar.idrissi@ims.local": { headline: "Production Systems Manager", industry: "Industrial Systems", status: "EMPLOYED", open: [false, false, false, true], academic: "GRADUATE" },
    "nora.elfassi@ims.local": { headline: "IMS student · Digital transformation", industry: "Consulting", status: "STUDYING", open: [true, true, false, false], academic: "STUDENT" },
    "karim.berrada@ims.local": { headline: "Founder at TexLab", industry: "Entrepreneurship", status: "SELF_EMPLOYED", open: [false, false, false, true], academic: "GRADUATE" },
  };
  for (const [email, d] of Object.entries(details)) {
    const uid = await id(email);
    await sql`UPDATE "profiles" SET "headline" = COALESCE("headline", ${d.headline}), "industry" = COALESCE("industry", ${d.industry}),
        "professional_status" = COALESCE("professional_status", ${d.status}), "academic_status" = COALESCE("academic_status", ${d.academic}),
        "country_code" = COALESCE("country_code", 'MA'),
        "cohort_id" = COALESCE("cohort_id", (SELECT c."id" FROM "cohorts" c WHERE c."graduation_year" = "profiles"."graduation_year")),
        "enrollment_year" = COALESCE("enrollment_year", "graduation_year" - 3),
        "open_to_internship" = ${d.open[0]}, "open_to_pfe" = ${d.open[1]}, "open_to_employment" = ${d.open[2]}, "open_to_collaboration" = ${d.open[3]}
      WHERE "user_id" = ${uid}`;
    await sql`INSERT INTO "skills" ("id", "name", "name_key")
      SELECT DISTINCT ON (lower(btrim(s))) 'sk_' || md5(lower(btrim(s))), btrim(s), lower(btrim(s))
      FROM "profiles" p, unnest(string_to_array(p."skills", ',')) s WHERE p."user_id" = ${uid} AND btrim(s) <> ''
      ON CONFLICT ("name_key") DO NOTHING`;
    await sql`INSERT INTO "profile_skills" ("user_id", "skill_id", "kind")
      SELECT DISTINCT ${uid}, 'sk_' || md5(lower(btrim(s))), 'TECHNICAL' FROM "profiles" p, unnest(string_to_array(p."skills", ',')) s
      WHERE p."user_id" = ${uid} AND btrim(s) <> '' ON CONFLICT DO NOTHING`;
  }
  const salma = await id("salma.benali@ims.local");
  const youssef = await id("youssef.amrani@ims.local");
  const admin = await id("admin@ims.local");
  await sql`INSERT INTO "profile_entries" ("id", "user_id", "kind", "title", "organization", "location", "start_year", "start_month", "is_current", "description")
    VALUES ('seed-salma-job', ${salma}, 'JOB', 'Data Scientist', 'OCP Group', 'Casablanca', 2023, 9, true, 'Predictive maintenance models for industrial equipment.'),
           ('seed-salma-pfe', ${salma}, 'PFE', 'Anomaly detection for textile machines', 'ESITH', 'Casablanca', 2023, 2, false, 'Final-year project.')
    ON CONFLICT DO NOTHING`;
  for (const [uid, cohort] of [[salma, "cohort-ims-2023"], [youssef, "cohort-ims-2021"]] as const) {
    await sql`INSERT INTO "member_verifications" ("user_id", "status", "claimed_status", "claimed_cohort_id", "evidence", "submitted_at", "reviewed_by", "reviewed_at")
      VALUES (${uid}, 'VERIFIED_GRADUATE', 'GRADUATE', ${cohort}, 'Seed data', now(), ${admin}, now()) ON CONFLICT DO NOTHING`;
  }
  const groups: [string, string, string, string, string | null, string][] = [
    ["seed-group-dsai", "data-science-ai", "Data Science & AI", "INTEREST", null, "PUBLIC"],
    ["seed-group-entrepreneurs", "entrepreneurship", "Entrepreneurship", "INTEREST", null, "PRIVATE"],
    ["seed-group-ims-2023", "ims-2023", "IMS 2023", "COHORT", "cohort-ims-2023", "PUBLIC"],
  ];
  for (const [gid, slug, name, kind, cohort, visibility] of groups) {
    await sql`INSERT INTO "groups" ("id", "slug", "name", "description", "kind", "visibility", "cohort_id", "created_by")
      VALUES (${gid}, ${slug}, ${name}, ${`Community space for ${name}.`}, ${kind}, ${visibility}, ${cohort}, ${admin}) ON CONFLICT DO NOTHING`;
    await sql`INSERT INTO "group_memberships" ("group_id", "user_id", "role", "status") VALUES (${gid}, ${admin}, 'OWNER', 'ACTIVE') ON CONFLICT DO NOTHING`;
  }
  await sql`INSERT INTO "group_memberships" ("group_id", "user_id", "role", "status") VALUES
    ('seed-group-dsai', ${salma}, 'MODERATOR', 'ACTIVE'), ('seed-group-ims-2023', ${salma}, 'MEMBER', 'ACTIVE') ON CONFLICT DO NOTHING`;
  await sql`INSERT INTO "group_posts" ("id", "group_id", "author_id", "kind", "title", "body") VALUES
    ('seed-post-1', 'seed-group-dsai', ${salma}, 'DISCUSSION', 'Welcome', 'Share your favourite resources on industrial machine learning.')
    ON CONFLICT DO NOTHING`;
  const [low, high] = Buffer.compare(Buffer.from(salma), Buffer.from(youssef)) < 0 ? [salma, youssef] : [youssef, salma];
  await sql`INSERT INTO "connections" ("low_user_id", "high_user_id", "requested_by", "status", "responded_at")
    VALUES (${low}, ${high}, ${salma}, 'ACCEPTED', now()) ON CONFLICT DO NOTHING`;
}
