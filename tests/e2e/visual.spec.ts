import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Browser } from "@playwright/test";

import { open, signIn } from "./helpers";
import { userId } from "./local-credentials";

// Visual refinement captures. Run with VISUAL_PHASE=before or VISUAL_PHASE=after:
//   $env:VISUAL_PHASE="after"; npx playwright test tests/e2e/visual.spec.ts
// Screenshots go to docs/visual-refinement/screenshots/<phase>/; axe results to
// docs/visual-refinement/axe-<phase>.json. Skipped in normal E2E runs.

const phase = process.env.VISUAL_PHASE;
// VISUAL_THEME=light forces the light theme (the app defaults to dark via next-themes).
const theme = process.env.VISUAL_THEME === "light" ? "light" : "dark";
const suffix = theme === "light" ? "-light" : "";
test.skip(!phase, "Set VISUAL_PHASE=before|after to capture screenshots.");
test.describe.configure({ mode: "serial" });

const out = `docs/visual-refinement/screenshots/${phase}${suffix}`;
const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
] as const;

const memberPages = () => [
  ["dashboard", "/dashboard"],
  ["directory", "/members"],
  ["profile-view", `/members/${userId("salma.benali@ims.local")}`],
  ["profile-edit", "/profile"],
  ["network", "/network"],
  ["messages", "/messages"],
  ["communities", "/communities"],
  ["group", "/communities/data-science-ai"],
  ["privacy", "/account-privacy"],
] as const;

async function newContext(browser: Browser, width: number, height: number) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
  if (theme === "light") await context.addInitScript(() => window.localStorage.setItem("theme", "light"));
  return context;
}

test("public and authentication pages", async ({ browser }) => {
  mkdirSync(out, { recursive: true });
  for (const vp of viewports) {
    const context = await newContext(browser, vp.width, vp.height);
    const page = await context.newPage();
    for (const [name, url] of [["landing", "/"], ["sign-in", "/sign-in"], ["sign-up", "/sign-up"]] as const) {
      await open(page, url);
      await page.screenshot({ path: `${out}/${vp.name}-${name}.png`, fullPage: true });
    }
    await context.close();
  }
});

test("member pages", async ({ browser }) => {
  const axe: Record<string, { id: string; impact: string | null | undefined; nodes: number }[]> = {};
  for (const vp of viewports) {
    const context = await newContext(browser, vp.width, vp.height);
    const page = await context.newPage();
    await signIn(page, "salma.benali@ims.local");
    for (const [name, url] of memberPages()) {
      await open(page, url);
      await page.screenshot({ path: `${out}/${vp.name}-${name}.png`, fullPage: true });
      // No horizontal overflow on any page.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect.soft(overflow, `${vp.name} ${name} horizontal overflow`).toBeLessThanOrEqual(1);
      if (vp.name === "desktop") {
        const result = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
        axe[name] = result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
      }
    }
    await context.close();
  }
  writeFileSync(`docs/visual-refinement/axe-${phase}${suffix}.json`, JSON.stringify(axe, null, 2) + "\n");
});

test("admin pages", async ({ browser }) => {
  const context = await newContext(browser, 1440, 900);
  const page = await context.newPage();
  await signIn(page, "admin@ims.local");
  for (const [name, url] of [["admin", "/admin"], ["admin-accounts", "/admin/accounts"], ["admin-verifications", "/admin/verifications"]] as const) {
    await open(page, url);
    await page.screenshot({ path: `${out}/desktop-${name}.png`, fullPage: true });
  }
  await context.close();
});
