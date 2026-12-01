"use server";

import {
  archiveGroup,
  createGroup,
  createPost,
  deletePost,
  dismissReport,
  joinGroup,
  leaveGroup,
  removeMember,
  reportPost,
  reviewJoinRequest,
  setMemberRole,
  transferOwnership,
} from "@/server/communities/service";
import { field, runFormAction } from "@/server/ui/action";

// Fixed internal destinations only: the slug is validated before building the path.
function groupPath(form: FormData): `/${string}` {
  const slug = field(form, "slug") ?? "";
  return /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug) ? `/communities/${slug}` : "/communities";
}

export async function createGroupAction(form: FormData) {
  await runFormAction("/communities", () => createGroup({
    name: field(form, "name") ?? "", description: field(form, "description"), kind: field(form, "kind"),
    visibility: field(form, "visibility"), cohortId: field(form, "cohortId") ?? "",
  }), "Group created.");
}

export async function joinGroupAction(form: FormData) {
  await runFormAction(groupPath(form), () => joinGroup(field(form, "slug")),
    (status) => (status === "PENDING" ? "Request sent. A group moderator will review it." : "Welcome to the group."));
}

export async function leaveGroupAction(form: FormData) {
  await runFormAction(groupPath(form), () => leaveGroup(field(form, "slug")), "You left the group.");
}

export async function createPostAction(form: FormData) {
  await runFormAction(groupPath(form), () => createPost(field(form, "slug"), {
    kind: field(form, "kind") ?? "DISCUSSION", title: field(form, "title"), body: field(form, "body") ?? "",
    eventAt: field(form, "eventAt"), eventLocation: field(form, "eventLocation"),
  }), "Published.");
}

export async function deletePostAction(form: FormData) {
  await runFormAction(groupPath(form), () => deletePost(field(form, "slug"), field(form, "postId")), "Post removed.");
}

export async function reportPostAction(form: FormData) {
  await runFormAction(groupPath(form), () => reportPost(field(form, "slug"), field(form, "postId"), field(form, "reason")),
    "Thank you. Group moderators will review this post.");
}

export async function dismissReportAction(form: FormData) {
  await runFormAction(groupPath(form), () => dismissReport(field(form, "slug"), field(form, "reportId")), "Report dismissed.");
}

export async function reviewRequestAction(form: FormData) {
  await runFormAction(groupPath(form), () => reviewJoinRequest(field(form, "slug"), field(form, "userId"), field(form, "decision")), "Request reviewed.");
}

export async function setRoleAction(form: FormData) {
  await runFormAction(groupPath(form), () => setMemberRole(field(form, "slug"), field(form, "userId"), field(form, "role")), "Role updated.");
}

export async function removeMemberAction(form: FormData) {
  await runFormAction(groupPath(form), () => removeMember(field(form, "slug"), field(form, "userId"), field(form, "ban") === "1"), "Member updated.");
}

export async function transferOwnershipAction(form: FormData) {
  await runFormAction(groupPath(form), () => transferOwnership(field(form, "slug"), field(form, "userId")), "Ownership transferred.");
}

export async function archiveGroupAction(form: FormData) {
  await runFormAction("/communities", () => archiveGroup(field(form, "slug")), "Group archived.");
}
