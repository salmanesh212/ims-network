"use server";

import { getOwnProfile, ProfileUpdateError, profileUpdateSchema, updateOwnProfile } from "@/server/profile";
import { professionalSettingsSchema } from "@/server/profile/professional-validation";
import {
  ProfileActionError,
  addLanguage,
  deleteProfileEntry,
  removeLanguage,
  saveProfileEntry,
  setProfileLinks,
  setSkills,
  updateProfessionalSettings,
} from "@/server/profile/professional";
import { submitVerificationRequest } from "@/server/profile/verification";
import { field, runFormAction } from "@/server/ui/action";

const PATH = "/profile";

const FIELD_LABELS: Record<string, string> = {
  displayName: "Display name", program: "Program", graduationYear: "Graduation year", bio: "Bio", jobTitle: "Job title",
  company: "Company", location: "City", mentorship: "Mentorship", headline: "Headline", enrollmentYear: "Enrollment year",
  industry: "Industry", countryCode: "Country code", academicStatus: "Academic status", professionalStatus: "Professional status",
};

function firstIssue(error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const issue = error.issues[0];
  const field = FIELD_LABELS[String(issue?.path[0] ?? "")];
  return field ? `${field}: ${issue.message}` : "Please check the profile fields.";
}

/**
 * One form for the whole profile. Both inputs are validated before anything is
 * written, then the existing services save them (basic profile, then the
 * professional details). The structured skills keep the legacy text in sync.
 */
export async function saveProfileAction(form: FormData) {
  await runFormAction(PATH, async () => {
    const basics = {
      displayName: field(form, "displayName") ?? "",
      program: field(form, "program"),
      graduationYear: field(form, "graduationYear"),
      bio: field(form, "bio"),
      jobTitle: field(form, "jobTitle"),
      company: field(form, "company"),
      location: field(form, "location"),
      mentorship: field(form, "mentorship") ?? "",
    };
    const settings = {
      headline: field(form, "headline"),
      academicStatus: field(form, "academicStatus") ?? "",
      enrollmentYear: field(form, "enrollmentYear"),
      cohortId: field(form, "cohortId") ?? "",
      industry: field(form, "industry"),
      professionalStatus: field(form, "professionalStatus") ?? "",
      countryCode: field(form, "countryCode"),
      openToInternship: form.get("openToInternship") === "on",
      openToPfe: form.get("openToPfe") === "on",
      openToEmployment: form.get("openToEmployment") === "on",
      openToCollaboration: form.get("openToCollaboration") === "on",
      profileVisibility: field(form, "profileVisibility"),
      contactVisibility: field(form, "contactVisibility"),
      messagePermission: field(form, "messagePermission"),
    };
    const basicCheck = profileUpdateSchema.safeParse({ ...basics, skills: null });
    if (!basicCheck.success) throw new ProfileActionError("INVALID_INPUT", firstIssue(basicCheck.error));
    const settingsCheck = professionalSettingsSchema.safeParse(settings);
    if (!settingsCheck.success) throw new ProfileActionError("INVALID_INPUT", firstIssue(settingsCheck.error));

    const current = await getOwnProfile();
    try {
      await updateOwnProfile({ ...basics, skills: current.skills });
    } catch (error) {
      if (error instanceof ProfileUpdateError) throw new ProfileActionError("PROFILE", error.message);
      throw error;
    }
    await updateProfessionalSettings(settings);
  }, "Profile saved.");
}

export async function saveEntryAction(form: FormData) {
  await runFormAction(PATH, () => saveProfileEntry({
    id: field(form, "id") ?? "",
    kind: field(form, "kind"),
    title: field(form, "title") ?? "",
    organization: field(form, "organization"),
    location: field(form, "location"),
    startYear: field(form, "startYear"),
    startMonth: field(form, "startMonth"),
    endYear: field(form, "endYear"),
    endMonth: field(form, "endMonth"),
    isCurrent: form.get("isCurrent") === "on",
    description: field(form, "description"),
    url: field(form, "url") ?? "",
  }), "Entry saved.");
}

export async function deleteEntryAction(form: FormData) {
  await runFormAction(PATH, () => deleteProfileEntry(field(form, "id")), "Entry removed.");
}

export async function saveSkillsAction(form: FormData) {
  await runFormAction(PATH, async () => {
    await setSkills("TECHNICAL", field(form, "technical") ?? "");
    await setSkills("SOFT", field(form, "soft") ?? "");
  }, "Skills saved.");
}

export async function saveLinksAction(form: FormData) {
  await runFormAction(PATH, () => setProfileLinks({
    LINKEDIN: field(form, "LINKEDIN") ?? "",
    GITHUB: field(form, "GITHUB") ?? "",
    PORTFOLIO: field(form, "PORTFOLIO") ?? "",
  }), "Links saved.");
}

export async function addLanguageAction(form: FormData) {
  await runFormAction(PATH, () => addLanguage({ language: field(form, "language") ?? "", level: field(form, "level") }), "Language saved.");
}

export async function removeLanguageAction(form: FormData) {
  await runFormAction(PATH, () => removeLanguage(field(form, "language")), "Language removed.");
}

export async function requestVerificationAction(form: FormData) {
  await runFormAction(PATH, () => submitVerificationRequest({
    claimedStatus: field(form, "claimedStatus"),
    claimedCohortId: field(form, "claimedCohortId") ?? "",
    evidence: field(form, "evidence") ?? "",
  }), "Verification request sent. An administrator will review it.");
}
