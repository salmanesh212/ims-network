import { expect, test } from "@playwright/test";

import { open, signIn } from "./helpers";

// iPhone in Safari: runs in the "ios-safari" project (WebKit, iPhone 15 viewport, touch, user agent).
test.describe.configure({ mode: "serial" });

const pages = ["/dashboard", "/members", "/communities", "/messages", "/profile", "/network"];

test("Safari gets edge-to-edge layout and themed browser chrome", async ({ page }) => {
  await open(page, "/sign-in");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", /apple-touch-icon\.png/);
});

test("member pages fit the iPhone screen and never trigger input zoom", async ({ page }) => {
  await signIn(page, "salma.benali@ims.local");
  for (const url of pages) {
    await open(page, url);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect.soft(overflow, `${url} horizontal overflow`).toBeLessThanOrEqual(1);
    // iOS Safari zooms into any focused field whose text is smaller than 16px.
    const small = await page.evaluate(() => [...document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]), select, textarea")]
      .filter((el) => (el as HTMLElement).offsetParent !== null && parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => (el as HTMLInputElement).name || el.id || el.tagName));
    expect.soft(small, `${url} fields under 16px`).toEqual([]);
    await page.screenshot({ path: `docs/visual-refinement/screenshots/ios-safari/${url.slice(1)}.png`, fullPage: false });
  }
});

test("the bottom tab bar navigates and never hides page content", async ({ page }) => {
  await signIn(page, "salma.benali@ims.local");
  const tabbar = page.getByRole("navigation", { name: "Primary" });
  await expect(tabbar).toBeVisible();
  await expect(tabbar.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await tabbar.getByRole("link", { name: "Directory" }).tap();
  await page.waitForURL("**/members");
  await expect(tabbar.getByRole("link", { name: "Directory" })).toHaveAttribute("aria-current", "page");
  // Every tab is a comfortable touch target.
  for (const box of await tabbar.getByRole("link").evaluateAll((links) => links.map((l) => l.getBoundingClientRect().height))) {
    expect(box).toBeGreaterThanOrEqual(44);
  }
  // At the bottom of a long page, the last element sits above the tab bar.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const gap = await page.evaluate(() => {
    const bar = document.querySelector(".ims-tabbar")!.getBoundingClientRect();
    const main = document.querySelector("#member-content")!;
    const last = [...main.querySelectorAll("*")].filter((el) => (el as HTMLElement).offsetParent !== null).pop()!;
    return bar.top - last.getBoundingClientRect().bottom;
  });
  expect(gap).toBeGreaterThanOrEqual(0);
});

test("the tab bar is hidden on wide screens", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await signIn(page, "salma.benali@ims.local");
  await expect(page.locator(".ims-tabbar")).toBeHidden();
  await context.close();
});
