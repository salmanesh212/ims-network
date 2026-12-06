import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { memberNavigation } from "../../src/components/layout/member-navigation";
import { AVATAR_TONES, avatarTone } from "../../src/components/members/avatar-tone";

const member = memberNavigation({ canAdmin: false, canRecover: false });
const admin = memberNavigation({ canAdmin: true, canRecover: true });

describe("member navigation", () => {
  it("keeps settings pages out of the main group", () => {
    assert.deepEqual(member.account.map((i) => i.href), ["/moderation", "/account-privacy", "/install"]);
    assert.ok(member.main.every((i) => !member.account.includes(i)));
  });

  it("adds administration and recovery only when allowed", () => {
    assert.equal(member.all.some((i) => i.href === "/admin"), false);
    assert.deepEqual(admin.account.map((i) => i.href), ["/admin", "/moderation", "/account-privacy", "/install", "/account-recovery"]);
  });

  it("finds the current page for nested routes", () => {
    assert.equal(member.current("/members/abc")?.href, "/members");
    assert.equal(admin.current("/admin/accounts/1")?.href, "/admin");
    assert.equal(member.current("/account-privacy")?.href, "/account-privacy");
    assert.equal(member.current("/unknown"), undefined);
  });

  it("marks pages without a tab as belonging to More", () => {
    assert.equal(member.isMorePage("/dashboard"), false);
    assert.equal(member.isMorePage("/communities/textile"), false);
    assert.equal(member.isMorePage("/profile"), true);
    assert.equal(member.isMorePage("/notifications"), true);
    assert.equal(member.isMorePage("/unknown"), false);
  });

  it("keeps the phone tab bar to four tabs plus More", () => {
    assert.deepEqual(member.tabs.map((t) => t.label), ["Home", "Directory", "Groups", "Messages"]);
  });
});

describe("avatar tone", () => {
  it("is stable and within range", () => {
    for (const id of ["a", "user-1", "f3c2a9e0-1111-4222-8333-944455556666", ""]) {
      const tone = avatarTone(id);
      assert.equal(tone, avatarTone(id));
      assert.ok(tone >= 0 && tone < AVATAR_TONES);
    }
  });

  it("spreads ids across tones", () => {
    const tones = new Set(Array.from({ length: 64 }, (_, i) => avatarTone(`member-${i}`)));
    assert.ok(tones.size >= 6);
  });
});
