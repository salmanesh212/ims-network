// Pure authorization and state-machine rules for profiles, connections and
// messaging permissions. No I/O: every function is unit-tested in tests/unit.

export type ProfileVisibility = "MEMBERS" | "CONNECTIONS" | "HIDDEN";
export type ContactVisibility = "MEMBERS" | "CONNECTIONS" | "PRIVATE";
export type MessagePermission = "MEMBERS" | "CONNECTIONS";
export type ConnectionStatus = "PENDING" | "ACCEPTED";

/** How the viewer relates to the profile owner. Blocks are resolved first. */
export type Relation = {
  self: boolean;
  blocked: boolean; // a block exists in either direction
  connected: boolean;
  platformAdmin: boolean;
};

export function canViewProfile(visibility: ProfileVisibility, r: Relation): boolean {
  if (r.self) return true;
  if (r.blocked) return false;
  if (r.platformAdmin) return true; // authorized administrators (account review)
  if (visibility === "MEMBERS") return true;
  if (visibility === "CONNECTIONS") return r.connected;
  return false;
}

/** Discoverable in the directory and in group member lists. Admins see the directory like members. */
export function isDiscoverable(visibility: ProfileVisibility, r: Relation): boolean {
  if (r.self) return true;
  if (r.blocked) return false;
  if (visibility === "MEMBERS") return true;
  if (visibility === "CONNECTIONS") return r.connected;
  return false;
}

/** External links and contact preferences. Administrators get no extra access. */
export function canViewContact(visibility: ContactVisibility, r: Relation): boolean {
  if (r.self) return true;
  if (r.blocked) return false;
  if (visibility === "MEMBERS") return true;
  if (visibility === "CONNECTIONS") return r.connected;
  return false;
}

/** Starting a NEW conversation. Existing conversations stay usable unless blocked. */
export function canStartConversation(permission: MessagePermission, r: Relation): boolean {
  if (r.self || r.blocked) return false;
  return permission === "MEMBERS" || r.connected;
}

export function canonicalPair(a: string, b: string): { low: string; high: string } {
  if (!a || !b || a === b) throw new Error("A connection needs two different members.");
  // Must match the database CHECK, which compares with COLLATE "C" (byte order).
  return Buffer.compare(Buffer.from(a), Buffer.from(b)) < 0 ? { low: a, high: b } : { low: b, high: a };
}

export type ConnectionRow = { status: ConnectionStatus; requestedBy: string } | null;
export type ConnectionAction = "REQUEST" | "ACCEPT" | "DECLINE" | "CANCEL" | "REMOVE";
export type ConnectionOutcome =
  | { ok: true; next: ConnectionRow }
  | { ok: false; error: "SELF" | "BLOCKED" | "DUPLICATE" | "ALREADY_CONNECTED" | "NOT_FOUND" | "NOT_ALLOWED" };

/**
 * Connection state machine. `actor` acts on the pair (actor, other).
 * Declined, cancelled and removed connections leave no row.
 */
export function connectionTransition(
  current: ConnectionRow,
  actor: string,
  other: string,
  action: ConnectionAction,
  blocked: boolean,
): ConnectionOutcome {
  if (actor === other) return { ok: false, error: "SELF" };
  switch (action) {
    case "REQUEST":
      if (blocked) return { ok: false, error: "BLOCKED" };
      if (!current) return { ok: true, next: { status: "PENDING", requestedBy: actor } };
      if (current.status === "ACCEPTED") return { ok: false, error: "ALREADY_CONNECTED" };
      // A crossing request from the other member accepts the pending one.
      if (current.requestedBy === other) return { ok: true, next: { status: "ACCEPTED", requestedBy: other } };
      return { ok: false, error: "DUPLICATE" };
    case "ACCEPT":
      if (blocked) return { ok: false, error: "BLOCKED" };
      if (!current || current.status !== "PENDING") return { ok: false, error: "NOT_FOUND" };
      if (current.requestedBy === actor) return { ok: false, error: "NOT_ALLOWED" };
      return { ok: true, next: { status: "ACCEPTED", requestedBy: current.requestedBy } };
    case "DECLINE":
      if (!current || current.status !== "PENDING") return { ok: false, error: "NOT_FOUND" };
      if (current.requestedBy === actor) return { ok: false, error: "NOT_ALLOWED" };
      return { ok: true, next: null };
    case "CANCEL":
      if (!current || current.status !== "PENDING") return { ok: false, error: "NOT_FOUND" };
      if (current.requestedBy !== actor) return { ok: false, error: "NOT_ALLOWED" };
      return { ok: true, next: null };
    case "REMOVE":
      if (!current || current.status !== "ACCEPTED") return { ok: false, error: "NOT_FOUND" };
      return { ok: true, next: null };
  }
}

// ----------------------------------------------------------------- Groups

export type GroupRole = "OWNER" | "ADMIN" | "MODERATOR" | "MEMBER";
export type GroupMembershipStatus = "ACTIVE" | "PENDING" | "BANNED";
export type GroupMembership = { role: GroupRole; status: GroupMembershipStatus } | null;

const roleRank: Record<GroupRole, number> = { MEMBER: 0, MODERATOR: 1, ADMIN: 2, OWNER: 3 };

export function isActiveMember(m: GroupMembership): boolean {
  return m?.status === "ACTIVE";
}

/** Reading posts and the member list of a group. Platform admins do not bypass private groups. */
export function canReadGroup(visibility: "PUBLIC" | "PRIVATE", m: GroupMembership): boolean {
  if (m?.status === "BANNED") return false;
  return visibility === "PUBLIC" || isActiveMember(m);
}

export function canPostInGroup(kind: "DISCUSSION" | "ANNOUNCEMENT" | "EVENT", m: GroupMembership): boolean {
  if (!isActiveMember(m)) return false;
  if (kind === "DISCUSSION") return true;
  return roleRank[m!.role] >= roleRank.MODERATOR;
}

export function canModerateGroup(m: GroupMembership): boolean {
  return isActiveMember(m) && roleRank[m!.role] >= roleRank.MODERATOR;
}

/** Changing another member's role or membership. Only strictly higher roles may act; owners are transferred, never demoted directly. */
export function canManageMember(actor: GroupMembership, target: GroupMembership, newRole?: GroupRole): boolean {
  if (!isActiveMember(actor) || !target) return false;
  if (target.role === "OWNER" || newRole === "OWNER") return false;
  const a = roleRank[actor!.role];
  if (a < roleRank.ADMIN) return target.status === "PENDING" && a >= roleRank.MODERATOR && newRole === undefined;
  if (roleRank[target.role] >= a) return false;
  return newRole === undefined || roleRank[newRole] < a;
}

export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}
