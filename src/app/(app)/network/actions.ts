"use server";

import {
  blockMember,
  cancelConnectionRequest,
  removeConnection,
  respondToConnection,
  sendConnectionRequest,
  toggleSavedMember,
  unblockMember,
} from "@/server/network/connections";
import { field, runFormAction } from "@/server/ui/action";

// Returns to a fixed internal page chosen from an allow-list (no open redirect).
function back(form: FormData): `/${string}` {
  const target = field(form, "target") ?? "";
  switch (field(form, "return")) {
    case "member": return /^[A-Za-z0-9_-]{1,255}$/.test(target) ? `/members/${target}` : "/network";
    case "directory": return "/members";
    default: return "/network";
  }
}

export async function connectAction(form: FormData) {
  await runFormAction(back(form), async () => {
    const status = await sendConnectionRequest(field(form, "target"), field(form, "message"));
    if (status === "ACCEPTED") return;
  }, "Connection request sent.");
}

export async function acceptAction(form: FormData) {
  await runFormAction(back(form), () => respondToConnection(field(form, "target"), "ACCEPT"), "You are now connected.");
}

export async function declineAction(form: FormData) {
  await runFormAction(back(form), () => respondToConnection(field(form, "target"), "DECLINE"), "Request declined.");
}

export async function cancelAction(form: FormData) {
  await runFormAction(back(form), () => cancelConnectionRequest(field(form, "target")), "Request cancelled.");
}

export async function removeConnectionAction(form: FormData) {
  await runFormAction(back(form), () => removeConnection(field(form, "target")), "Connection removed.");
}

export async function blockAction(form: FormData) {
  await runFormAction(field(form, "return") === "member" ? "/network" : back(form), () => blockMember(field(form, "target")),
    "Member blocked. They can no longer find you, contact you or connect with you.");
}

export async function unblockAction(form: FormData) {
  await runFormAction("/network", () => unblockMember(field(form, "target")), "Member unblocked.");
}

export async function toggleSavedAction(form: FormData) {
  await runFormAction(back(form), () => toggleSavedMember(field(form, "target")), "Saved members updated.");
}
