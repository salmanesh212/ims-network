"use server";

import { createCohort, decideVerification } from "@/server/profile/verification";
import { field, runFormAction } from "@/server/ui/action";

export async function decideVerificationAction(form: FormData) {
  await runFormAction("/admin/verifications", () => decideVerification(field(form, "userId"), field(form, "decision"), field(form, "note")),
    "Decision recorded in the audit log.");
}

export async function createCohortAction(form: FormData) {
  await runFormAction("/admin/verifications", () => createCohort({
    label: field(form, "label") ?? "", enrollmentYear: field(form, "enrollmentYear"), graduationYear: field(form, "graduationYear"),
  }), "Promotion created.");
}
