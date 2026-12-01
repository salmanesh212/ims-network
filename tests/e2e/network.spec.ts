import { expect, test } from "@playwright/test";

import { as, expectFlash, expectNotFound, open } from "./helpers";
import { localDb, userId } from "./local-credentials";

// End-to-end checks for Milestones 1–4 against the local seeded stack.
// Each test restores the data it changes so the suite can be re-run.

const MEMBER = "membre@ims.local";
const ADMIN = "admin@ims.local";

test.describe.configure({ mode: "serial" });

test.afterAll(() => {
  const me = userId(MEMBER);
  localDb(`
    DELETE FROM "profile_entries" WHERE "user_id" = '${me}';
    DELETE FROM "profile_skills" WHERE "user_id" = '${me}';
    UPDATE "profiles" SET "profile_visibility" = 'MEMBERS', "message_permission" = 'MEMBERS', "skills" = NULL WHERE "user_id" = '${me}';
    DELETE FROM "member_verifications" WHERE "user_id" = '${me}';
    DELETE FROM "group_memberships" WHERE "user_id" = '${me}';
    DELETE FROM "group_posts" WHERE "author_id" = '${me}';
    DELETE FROM "user_blocks" WHERE "blocker_id" IN (SELECT id FROM "user" WHERE email LIKE '%@ims.local');
    DELETE FROM "connections" WHERE "status" = 'PENDING' OR "low_user_id" = '${me}' OR "high_user_id" = '${me}'
      OR "requested_by" IN (SELECT id FROM "user" WHERE email IN ('imane.tazi@ims.local'));
    UPDATE "profiles" SET "message_permission" = 'MEMBERS' WHERE "user_id" IN (SELECT id FROM "user" WHERE email LIKE '%@ims.local');`);
});

test("a member builds a professional profile that others can see", async ({ browser }) => {
  const title = `Process Engineer ${Date.now()}`;
  const member = await as(browser, MEMBER);
  await open(member.page, "/profile");
  const experience = member.page.locator("section", { has: member.page.getByRole("heading", { name: "Experience", exact: true }) });
  await experience.getByText("Add experience").click();
  await experience.getByLabel("Title").last().fill(title);
  await experience.getByLabel("Organization").last().fill("Renault Group");
  await experience.getByLabel("Start year").last().fill("2024");
  await experience.getByLabel("Ongoing").last().check();
  await experience.getByRole("button", { name: "Add" }).click();
  await expectFlash(member.page, "Entry saved.");

  await member.page.getByLabel(/Technical skills/).fill("Lean, Python, python, Six Sigma");
  await member.page.getByRole("button", { name: "Save skills" }).click();
  await expectFlash(member.page, "Skills saved.");

  const other = await as(browser, "salma.benali@ims.local");
  await open(other.page, `/members/${userId(MEMBER)}`);
  await expect(other.page.getByRole("heading", { name: title })).toBeVisible();
  await expect(other.page.getByRole("link", { name: "Six Sigma" })).toBeVisible();
  await expect(other.page.getByRole("link", { name: "Python", exact: true })).toHaveCount(1);
  await Promise.all([member.close(), other.close()]);
});

test("one profile form saves identity, studies, career and privacy together", async ({ browser }) => {
  const member = await as(browser, MEMBER);
  await open(member.page, "/profile");
  const form = member.page.getByRole("region", { name: "Profile details" });
  await form.getByLabel("Professional headline").fill("Process engineer · Lean");
  await form.getByLabel("Job title").fill("Process Engineer");
  await form.getByLabel("Company").fill("Yazaki");
  await form.getByLabel("Graduation year").fill("2022");
  await form.getByLabel("Mentorship").selectOption("open");
  await form.getByLabel("Internships").check();
  await form.getByRole("button", { name: "Save profile" }).click();
  await expectFlash(member.page, "Profile saved.");

  await open(member.page, `/members/${userId(MEMBER)}`);
  await expect(member.page.getByText("Process engineer · Lean")).toBeVisible();
  await expect(member.page.getByText("Process Engineer · Yazaki")).toBeVisible();
  await expect(member.page.getByText("Open to mentor")).toBeVisible();

  // Invalid input is rejected before anything is written.
  await open(member.page, "/profile");
  await form.getByLabel("Graduation year").fill("2090");
  await form.getByLabel("Professional headline").fill("Should not be saved");
  await form.getByRole("button", { name: "Save profile" }).click();
  await expectFlash(member.page, /Graduation year/);
  expect(localDb(`SELECT "headline" FROM "profiles" WHERE "user_id" = '${userId(MEMBER)}'`)).toBe("Process engineer · Lean");
  localDb(`UPDATE "profiles" SET "headline" = NULL, "job_title" = NULL, "company" = NULL, "graduation_year" = NULL, "mentorship" = NULL,
    "open_to_internship" = false WHERE "user_id" = '${userId(MEMBER)}'`);
  await member.close();
});

test("connections-only profiles are limited for others and hidden from their search", async ({ browser }) => {
  const member = await as(browser, MEMBER);
  await open(member.page, "/profile");
  await member.page.getByLabel("Who can see my profile").selectOption("CONNECTIONS");
  await member.page.getByRole("button", { name: "Save profile" }).click();
  await expectFlash(member.page, "Profile saved.");

  const stranger = await as(browser, "imane.tazi@ims.local");
  await open(stranger.page, `/members/${userId(MEMBER)}`);
  await expect(stranger.page.getByText("shares their full profile with connections only")).toBeVisible();
  await expect(stranger.page.getByRole("heading", { name: /Process Engineer/ })).toHaveCount(0);
  await open(stranger.page, "/members?q=local%20member");
  await expect(stranger.page.getByText("No members match these filters.")).toBeVisible();

  // The owner previews the restricted view.
  await open(member.page, `/members/${userId(MEMBER)}?preview=member`);
  await expect(member.page.getByText("shares their full profile with connections only")).toBeVisible();
  localDb(`UPDATE "profiles" SET "profile_visibility" = 'MEMBERS' WHERE "user_id" = '${userId(MEMBER)}'`);
  await Promise.all([member.close(), stranger.close()]);
});

test("the directory combines promotion, skill and company filters", async ({ browser }) => {
  const member = await as(browser, MEMBER);
  await open(member.page, "/members?cohort=cohort-ims-2023&skills=python");
  await expect(member.page.getByRole("heading", { name: /Salma Benali/ })).toBeVisible();
  await expect(member.page.locator(".ims-member-card")).toHaveCount(1);
  await expect(member.page.getByRole("link", { name: /Remove filter Promotion: IMS 2023/ })).toBeVisible();
  await open(member.page, "/members?company=capgemini");
  await expect(member.page.getByRole("heading", { name: /Youssef Amrani/ })).toBeVisible();
  await expect(member.page.locator(".ims-member-card")).toHaveCount(1);
  await open(member.page, "/members?open=pfe");
  await expect(member.page.getByRole("heading", { name: /Nora El Fassi/ })).toBeVisible();
  await open(member.page, "/members?year=abc");
  await expect(member.page.getByText("Invalid directory search")).toBeVisible();
  await member.close();
});

test("connection requests can be sent once, accepted and removed", async ({ browser }) => {
  const imane = await as(browser, "imane.tazi@ims.local");
  const omarId = userId("omar.idrissi@ims.local");
  await open(imane.page, `/members/${omarId}`);
  await imane.page.locator("summary", { hasText: "Connect" }).click();
  await imane.page.getByLabel("Add a short note (optional)").fill("Hello Omar, fellow IMS graduate here.");
  await imane.page.getByRole("button", { name: "Send request" }).click();
  await expectFlash(imane.page, "Connection request sent.");
  await expect(imane.page.getByText("Request sent", { exact: true })).toBeVisible();
  await expect(imane.page.getByRole("button", { name: "Send request" })).toHaveCount(0);

  const omar = await as(browser, "omar.idrissi@ims.local");
  await open(omar.page, "/network");
  const received = omar.page.getByRole("region", { name: "Requests received" });
  await expect(received.getByText("Hello Omar, fellow IMS graduate here.")).toBeVisible();
  await received.getByRole("button", { name: "Accept" }).click();
  await expectFlash(omar.page, "You are now connected.");
  await expect(omar.page.getByRole("region", { name: "Connections" }).getByText("Imane Tazi")).toBeVisible();

  await open(imane.page, `/members/${omarId}`);
  await expect(imane.page.getByText("Connected", { exact: true })).toBeVisible();
  await imane.page.getByRole("button", { name: "Remove connection" }).click();
  await expectFlash(imane.page, "Connection removed.");
  await Promise.all([imane.close(), omar.close()]);
});

test("a blocked member can no longer find, view or message the blocker", async ({ browser }) => {
  const karim = await as(browser, "karim.berrada@ims.local");
  const noraId = userId("nora.elfassi@ims.local");
  const karimId = userId("karim.berrada@ims.local");
  await open(karim.page, `/members/${noraId}`);
  await karim.page.locator("summary", { hasText: "More" }).click();
  await karim.page.getByRole("button", { name: "Block member" }).click();
  await expectFlash(karim.page, "Member blocked.");
  await expect(karim.page.getByRole("region", { name: "Blocked members" }).getByText("Nora El Fassi")).toBeVisible();

  const nora = await as(browser, "nora.elfassi@ims.local");
  await open(nora.page, "/members?q=karim");
  await expect(nora.page.getByText("No members match these filters.")).toBeVisible();
  await open(nora.page, `/members/${karimId}`);
  await expectNotFound(nora.page, "Karim Berrada");

  await karim.page.getByRole("region", { name: "Blocked members" }).getByRole("button", { name: "Unblock" }).click();
  await expectFlash(karim.page, "Member unblocked.");
  await Promise.all([karim.close(), nora.close()]);
});

test("members can restrict new conversations to their connections", async ({ browser }) => {
  localDb(`UPDATE "profiles" SET "message_permission" = 'CONNECTIONS' WHERE "user_id" = '${userId("youssef.amrani@ims.local")}'`);
  const omar = await as(browser, "omar.idrissi@ims.local");
  await open(omar.page, `/members/${userId("youssef.amrani@ims.local")}`);
  await expect(omar.page.getByText("accepts new conversations from connections only")).toBeVisible();
  await expect(omar.page.getByRole("button", { name: "Open private conversation" })).toHaveCount(0);

  // Salma is connected to Youssef (seed) and can still start a conversation.
  const salma = await as(browser, "salma.benali@ims.local");
  await open(salma.page, `/members/${userId("youssef.amrani@ims.local")}`);
  await expect(salma.page.getByRole("button", { name: "Open private conversation" })).toBeVisible();
  localDb(`UPDATE "profiles" SET "message_permission" = 'MEMBERS' WHERE "user_id" = '${userId("youssef.amrani@ims.local")}'`);
  await Promise.all([omar.close(), salma.close()]);
});

test("communities enforce membership, roles and promotion verification", async ({ browser }) => {
  const member = await as(browser, MEMBER);
  // Public interest group: join and discuss; no announcement type for ordinary members.
  await open(member.page, "/communities/data-science-ai");
  await member.page.getByRole("button", { name: "Join group" }).click();
  await expectFlash(member.page, "Welcome to the group.");
  await expect(member.page.getByLabel("Type")).toHaveCount(0);
  await member.page.locator("textarea[name=body]").fill("Hello from the E2E suite.");
  await member.page.getByRole("button", { name: "Publish" }).click();
  await expectFlash(member.page, "Published.");
  await expect(member.page.getByText("Hello from the E2E suite.")).toBeVisible();

  // Private group: posts hidden until a moderator approves the request.
  await open(member.page, "/communities/entrepreneurship");
  await expect(member.page.getByText("This group is private.")).toBeVisible();
  await member.page.getByRole("button", { name: "Request to join" }).click();
  await expectFlash(member.page, "Request sent.");

  // Promotion group: refused without a verified promotion.
  await open(member.page, "/communities/ims-2023");
  await member.page.getByRole("button", { name: "Join group" }).click();
  await expectFlash(member.page, "Promotion groups are open to members whose promotion has been verified.");

  const admin = await as(browser, ADMIN);
  await open(admin.page, "/communities/entrepreneurship");
  const requests = admin.page.getByRole("complementary", { name: "Group members" });
  await requests.getByRole("button", { name: "Accept" }).click();
  await expectFlash(admin.page, "Request reviewed.");
  await open(member.page, "/communities/entrepreneurship");
  await expect(member.page.getByRole("heading", { name: "Share with the group" })).toBeVisible();
  await Promise.all([member.close(), admin.close()]);
});

test("verification is granted only by an administrator and unlocks the promotion group", async ({ browser }) => {
  const member = await as(browser, MEMBER);
  await open(member.page, "/profile");
  const verification = member.page.getByRole("region", { name: "Member verification" });
  await verification.locator("summary", { hasText: "Request verification" }).click();
  await verification.getByRole("combobox", { name: "I am" }).selectOption("GRADUATE");
  await verification.getByRole("combobox", { name: "Promotion", exact: true }).selectOption({ label: "IMS 2023" });
  await verification.getByRole("textbox", { name: /How can an administrator confirm it/ }).fill("Diploma 2023, class representative.");
  await verification.getByRole("button", { name: "Send request" }).click();
  await expectFlash(member.page, "Verification request sent.");
  await expect(member.page.getByText("Your request is under review")).toBeVisible();

  const admin = await as(browser, ADMIN);
  await open(admin.page, "/admin/verifications");
  const row = admin.page.locator(".ims-post", { hasText: "Local Member" });
  await row.getByRole("button", { name: "Approve" }).click();
  await expectFlash(admin.page, "Decision recorded in the audit log.");
  expect(localDb(`SELECT count(*) FROM "audit_logs" WHERE "action" = 'VERIFICATION_APPROVED' AND "target_id" = '${userId(MEMBER)}'`)).not.toBe("0");

  await open(member.page, "/communities/ims-2023");
  await member.page.getByRole("button", { name: "Join group" }).click();
  await expectFlash(member.page, "Welcome to the group.");
  await Promise.all([member.close(), admin.close()]);
});

test("members cannot reach administration screens or hidden profiles", async ({ browser }) => {
  const member = await as(browser, MEMBER);
  await open(member.page, "/admin/verifications");
  await member.page.waitForURL("**/dashboard");
  localDb(`UPDATE "profiles" SET "profile_visibility" = 'HIDDEN' WHERE "user_id" = '${userId("imane.tazi@ims.local")}'`);
  await open(member.page, `/members/${userId("imane.tazi@ims.local")}`);
  await expectNotFound(member.page, "Imane Tazi");
  localDb(`UPDATE "profiles" SET "profile_visibility" = 'MEMBERS' WHERE "user_id" = '${userId("imane.tazi@ims.local")}'`);
  await open(member.page, "/communities/does-not-exist");
  await expectNotFound(member.page, "Join group");
  await member.close();
});
