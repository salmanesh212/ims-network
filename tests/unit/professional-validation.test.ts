import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cohortSchema,
  profileEntrySchema,
  profileLinksSchema,
  professionalSettingsSchema,
  skillListSchema,
  verificationRequestSchema,
} from "../../src/server/profile/professional-validation";

const entry = { kind: "JOB", title: "Engineer", organization: "", location: "", startYear: "2022", startMonth: "3", endYear: "", endMonth: "", isCurrent: "on", description: "", url: "" };

describe("profile entries", () => {
  it("accepts a current position and normalizes empty fields", () => {
    const parsed = profileEntrySchema.parse(entry);
    assert.equal(parsed.organization, null);
    assert.equal(parsed.startYear, 2022);
    assert.equal(parsed.isCurrent, true);
  });
  it("rejects an end date on a current entry, and an end before the start", () => {
    assert.equal(profileEntrySchema.safeParse({ ...entry, endYear: "2023" }).success, false);
    assert.equal(profileEntrySchema.safeParse({ ...entry, isCurrent: false, startYear: "2023", endYear: "2021" }).success, false);
  });
  it("accepts https links only and rejects credentials in URLs", () => {
    assert.equal(profileEntrySchema.safeParse({ ...entry, url: "http://example.com" }).success, false);
    assert.equal(profileEntrySchema.safeParse({ ...entry, url: "javascript:alert(1)" }).success, false);
    assert.equal(profileEntrySchema.safeParse({ ...entry, url: "https://user:pw@example.com" }).success, false);
    assert.equal(profileEntrySchema.safeParse({ ...entry, url: "https://example.com/project" }).success, true);
  });
  it("rejects unknown kinds and extra fields such as another user id", () => {
    assert.equal(profileEntrySchema.safeParse({ ...entry, kind: "HOBBY" }).success, false);
    assert.equal(profileEntrySchema.safeParse({ ...entry, userId: "someone-else" }).success, false);
  });
});

describe("skills", () => {
  it("splits, trims and de-duplicates case-insensitively", () => {
    assert.deepEqual(skillListSchema.parse(" Python, SQL ,python,  Machine   Learning,"), ["Python", "SQL", "Machine Learning"]);
  });
  it("limits length and count", () => {
    assert.equal(skillListSchema.safeParse("x".repeat(41)).success, false);
    assert.equal(skillListSchema.safeParse(Array.from({ length: 31 }, (_, i) => `s${i}`).join(",")).success, false);
  });
});

describe("links", () => {
  it("enforces the provider host for LinkedIn and GitHub", () => {
    assert.equal(profileLinksSchema.safeParse({ LINKEDIN: "https://evil.example/in/x", GITHUB: "", PORTFOLIO: "" }).success, false);
    assert.equal(profileLinksSchema.safeParse({ LINKEDIN: "https://www.linkedin.com/in/x", GITHUB: "https://github.com/x", PORTFOLIO: "https://me.dev" }).success, true);
    assert.equal(profileLinksSchema.safeParse({ LINKEDIN: "", GITHUB: "https://gist.github.com.evil.io/x", PORTFOLIO: "" }).success, false);
  });
});

describe("settings", () => {
  const base = {
    headline: "", academicStatus: "", enrollmentYear: "", cohortId: "", industry: "", professionalStatus: "", countryCode: "ma",
    openToInternship: false, openToPfe: "on", openToEmployment: false, openToCollaboration: false,
    profileVisibility: "MEMBERS", contactVisibility: "CONNECTIONS", messagePermission: "MEMBERS",
  };
  it("normalizes the country code and checkboxes", () => {
    const parsed = professionalSettingsSchema.parse(base);
    assert.equal(parsed.countryCode, "MA");
    assert.equal(parsed.openToPfe, true);
  });
  it("rejects unknown visibility values and malformed country codes", () => {
    assert.equal(professionalSettingsSchema.safeParse({ ...base, profileVisibility: "PUBLIC" }).success, false);
    assert.equal(professionalSettingsSchema.safeParse({ ...base, countryCode: "MAR" }).success, false);
  });
});

describe("verification and promotions", () => {
  it("requires evidence text", () => {
    assert.equal(verificationRequestSchema.safeParse({ claimedStatus: "GRADUATE", claimedCohortId: "", evidence: "short" }).success, false);
  });
  it("rejects a graduation year before enrollment", () => {
    assert.equal(cohortSchema.safeParse({ label: "IMS 2024", enrollmentYear: "2025", graduationYear: "2024" }).success, false);
    assert.equal(cohortSchema.safeParse({ label: "IMS 2024", enrollmentYear: "2021", graduationYear: "2024" }).success, true);
  });
});
