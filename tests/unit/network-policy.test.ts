import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  canManageMember,
  canModerateGroup,
  canPostInGroup,
  canReadGroup,
  canStartConversation,
  canViewContact,
  canViewProfile,
  canonicalPair,
  connectionTransition,
  isDiscoverable,
  slugify,
  type Relation,
} from "../../src/server/network/policy-core";

const member: Relation = { self: false, blocked: false, connected: false, platformAdmin: false };
const connected: Relation = { ...member, connected: true };
const blocked: Relation = { ...member, blocked: true, connected: true };
const admin: Relation = { ...member, platformAdmin: true };
const self: Relation = { ...member, self: true };

describe("profile visibility", () => {
  it("MEMBERS profiles are visible to every member", () => assert.equal(canViewProfile("MEMBERS", member), true));
  it("CONNECTIONS profiles need an accepted connection", () => {
    assert.equal(canViewProfile("CONNECTIONS", member), false);
    assert.equal(canViewProfile("CONNECTIONS", connected), true);
  });
  it("HIDDEN profiles are visible only to the owner and administrators", () => {
    assert.equal(canViewProfile("HIDDEN", connected), false);
    assert.equal(canViewProfile("HIDDEN", self), true);
    assert.equal(canViewProfile("HIDDEN", admin), true);
  });
  it("a block hides everything, even from a former connection", () => {
    assert.equal(canViewProfile("MEMBERS", blocked), false);
    assert.equal(isDiscoverable("MEMBERS", blocked), false);
    assert.equal(canViewContact("MEMBERS", blocked), false);
  });
  it("administrators do not see hidden profiles in the directory", () => {
    assert.equal(isDiscoverable("HIDDEN", admin), false);
    assert.equal(isDiscoverable("CONNECTIONS", admin), false);
  });
  it("contact links follow their own setting and give administrators no extra access", () => {
    assert.equal(canViewContact("PRIVATE", connected), false);
    assert.equal(canViewContact("PRIVATE", admin), false);
    assert.equal(canViewContact("CONNECTIONS", connected), true);
    assert.equal(canViewContact("CONNECTIONS", member), false);
    assert.equal(canViewContact("PRIVATE", self), true);
  });
});

describe("messaging permission", () => {
  it("allows any member unless restricted to connections", () => {
    assert.equal(canStartConversation("MEMBERS", member), true);
    assert.equal(canStartConversation("CONNECTIONS", member), false);
    assert.equal(canStartConversation("CONNECTIONS", connected), true);
  });
  it("never allows self or blocked conversations", () => {
    assert.equal(canStartConversation("MEMBERS", self), false);
    assert.equal(canStartConversation("MEMBERS", blocked), false);
  });
});

describe("connection state machine", () => {
  const pending = (by: string) => ({ status: "PENDING" as const, requestedBy: by });
  const accepted = { status: "ACCEPTED" as const, requestedBy: "a" };

  it("creates a pending request", () => {
    assert.deepEqual(connectionTransition(null, "a", "b", "REQUEST", false), { ok: true, next: pending("a") });
  });
  it("rejects self, duplicate, blocked and already-connected requests", () => {
    assert.deepEqual(connectionTransition(null, "a", "a", "REQUEST", false), { ok: false, error: "SELF" });
    assert.deepEqual(connectionTransition(pending("a"), "a", "b", "REQUEST", false), { ok: false, error: "DUPLICATE" });
    assert.deepEqual(connectionTransition(null, "a", "b", "REQUEST", true), { ok: false, error: "BLOCKED" });
    assert.deepEqual(connectionTransition(accepted, "a", "b", "REQUEST", false), { ok: false, error: "ALREADY_CONNECTED" });
  });
  it("a crossing request accepts the pending request from the other member", () => {
    assert.deepEqual(connectionTransition(pending("b"), "a", "b", "REQUEST", false), { ok: true, next: { status: "ACCEPTED", requestedBy: "b" } });
  });
  it("only the recipient accepts or declines", () => {
    assert.equal(connectionTransition(pending("a"), "a", "b", "ACCEPT", false).ok, false);
    assert.equal(connectionTransition(pending("a"), "b", "a", "ACCEPT", false).ok, true);
    assert.equal(connectionTransition(pending("a"), "a", "b", "DECLINE", false).ok, false);
    assert.deepEqual(connectionTransition(pending("a"), "b", "a", "DECLINE", false), { ok: true, next: null });
  });
  it("a blocked pair cannot accept", () => assert.equal(connectionTransition(pending("a"), "b", "a", "ACCEPT", true).ok, false));
  it("only the requester cancels; only accepted connections are removed", () => {
    assert.equal(connectionTransition(pending("a"), "b", "a", "CANCEL", false).ok, false);
    assert.deepEqual(connectionTransition(pending("a"), "a", "b", "CANCEL", false), { ok: true, next: null });
    assert.equal(connectionTransition(pending("a"), "a", "b", "REMOVE", false).ok, false);
    assert.deepEqual(connectionTransition(accepted, "b", "a", "REMOVE", false), { ok: true, next: null });
  });
  it("orders pairs by bytes, like the database collation", () => {
    assert.deepEqual(canonicalPair("b", "a"), { low: "a", high: "b" });
    assert.deepEqual(canonicalPair("Z", "a"), { low: "Z", high: "a" });
    assert.throws(() => canonicalPair("a", "a"));
  });
});

describe("group permissions", () => {
  const m = (role: "OWNER" | "ADMIN" | "MODERATOR" | "MEMBER", status: "ACTIVE" | "PENDING" | "BANNED" = "ACTIVE") => ({ role, status });
  it("private groups are readable by active members only", () => {
    assert.equal(canReadGroup("PRIVATE", null), false);
    assert.equal(canReadGroup("PRIVATE", m("MEMBER", "PENDING")), false);
    assert.equal(canReadGroup("PRIVATE", m("MEMBER")), true);
    assert.equal(canReadGroup("PUBLIC", null), true);
    assert.equal(canReadGroup("PUBLIC", m("MEMBER", "BANNED")), false);
  });
  it("members discuss; only moderators and above announce", () => {
    assert.equal(canPostInGroup("DISCUSSION", m("MEMBER")), true);
    assert.equal(canPostInGroup("ANNOUNCEMENT", m("MEMBER")), false);
    assert.equal(canPostInGroup("EVENT", m("MODERATOR")), true);
    assert.equal(canPostInGroup("DISCUSSION", null), false);
    assert.equal(canModerateGroup(m("MODERATOR", "PENDING")), false);
  });
  it("roles manage strictly lower roles only and never the owner", () => {
    assert.equal(canManageMember(m("ADMIN"), m("MEMBER"), "MODERATOR"), true);
    assert.equal(canManageMember(m("ADMIN"), m("ADMIN"), "MEMBER"), false);
    assert.equal(canManageMember(m("ADMIN"), m("MEMBER"), "ADMIN"), false);
    assert.equal(canManageMember(m("OWNER"), m("ADMIN"), "MEMBER"), true);
    assert.equal(canManageMember(m("OWNER"), m("OWNER"), "MEMBER"), false);
    assert.equal(canManageMember(m("OWNER"), m("MEMBER"), "OWNER"), false);
    assert.equal(canManageMember(m("MEMBER"), m("MEMBER", "PENDING")), false);
  });
  it("moderators only review pending requests", () => {
    assert.equal(canManageMember(m("MODERATOR"), m("MEMBER", "PENDING")), true);
    assert.equal(canManageMember(m("MODERATOR"), m("MEMBER"), "MEMBER"), false);
  });
  it("builds safe slugs", () => {
    assert.equal(slugify("Data Science & AI"), "data-science-ai");
    assert.equal(slugify("Économie  numérique!"), "economie-numerique");
  });
});
