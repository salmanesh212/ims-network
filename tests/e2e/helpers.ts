import { expect, type Browser, type Page } from "@playwright/test";

import { localPassword } from "./local-credentials";

export async function signIn(page: Page, email: string) {
  await page.goto("/sign-in");
  const emailInput = page.getByPlaceholder("name@example.com");
  const passwordInput = page.getByLabel("Password", { exact: true });
  const password = localPassword(email);
  // WebKit can finish hydrating after the first fill and reset the controlled
  // inputs; refill until both values have stuck.
  for (let attempt = 0; attempt < 6; attempt++) {
    await emailInput.fill(email);
    await passwordInput.fill(password);
    await page.waitForTimeout(250);
    if ((await emailInput.inputValue()) === email && (await passwordInput.inputValue()) === password) break;
  }
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

/** A signed-in page in its own browser context (separate cookies). */
export async function as(browser: Browser, email: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, email);
  await page.waitForLoadState("networkidle");
  return { page, close: () => context.close() };
}

export async function expectFlash(page: Page, text: string | RegExp) {
  await expect(page.locator(".ims-flash").filter({ hasText: text })).toBeVisible();
}

/** Navigates and waits until the page is hydrated, so forms use server actions rather than a native POST. */
export async function open(page: Page, url: string) {
  const response = await page.goto(url);
  await page.waitForLoadState("networkidle");
  return response;
}

/**
 * notFound() inside a streamed Suspense boundary keeps HTTP 200 but renders the
 * not-found page. Assert the not-found UI and that the protected content is absent.
 */
export async function expectNotFound(page: Page, absentText: string) {
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible();
  await expect(page.getByText(absentText, { exact: true })).toHaveCount(0);
}
