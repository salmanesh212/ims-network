import { expect, test, type Page } from "@playwright/test";

import { localPassword } from "./local-credentials";

async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  await page.getByPlaceholder("name@example.com").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(localPassword(email));
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

test("anonymous visitors are sent to sign-in from member pages", async ({ page }) => {
  await page.goto("/dashboard");
  await page.waitForURL("**/sign-in");
});

test("an admin reaches the administration overview", async ({ page }) => {
  await signIn(page, "admin@ims.local");
  await expect(page.getByRole("heading", { name: /Welcome,/ })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Pending approval/ })).toBeVisible();
});

test("a member cannot open the administration area", async ({ page }) => {
  await signIn(page, "membre@ims.local");
  await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(0);
  await page.goto("/admin");
  await page.waitForURL("**/dashboard");
});

test("the directory lists seeded alumni and searches by company", async ({ page }) => {
  await signIn(page, "membre@ims.local");
  await page.goto("/members?q=capgemini");
  await expect(page.getByText("Youssef Amrani").first()).toBeVisible();
  await expect(page.getByText("Salma Benali")).toHaveCount(0);
});
