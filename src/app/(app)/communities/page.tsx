import Link from "next/link";
import { Suspense } from "react";
import { Lock, UsersRound } from "lucide-react";

import { FlashNotice } from "@/components/network/flash-notice";
import { listGroups, type GroupSummary } from "@/server/communities/service";
import { listCohorts } from "@/server/profile/professional";

import { createGroupAction } from "./actions";

export default function CommunitiesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  return <Suspense fallback={<p role="status" className="ims-empty">Loading communities…</p>}><Communities searchParams={searchParams} /></Suspense>;
}

function activity(date: Date | null) {
  if (!date) return "No posts yet";
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  return days <= 0 ? "Active today" : days === 1 ? "Active yesterday" : days < 30 ? `Active ${days} days ago` : "Quiet recently";
}

function GroupCard({ group }: { group: GroupSummary }) {
  const status = group.membership?.status === "ACTIVE" ? "Member" : group.membership?.status === "PENDING" ? "Request pending" : null;
  return (
    <Link prefetch={false} href={`/communities/${group.slug}`} className="ims-member-card">
      <div className="ims-actions ims-row-between">
        <h3>{group.name}</h3>
        {group.visibility === "PRIVATE" && <Lock size={14} aria-label="Private group" />}
      </div>
      {group.description && <p className="ims-small ims-muted ims-clamp-3">{group.description}</p>}
      <div className="ims-chips">
        <span className="ims-chip ims-chip-strong">{group.kind === "COHORT" ? `Promotion${group.cohortLabel ? ` · ${group.cohortLabel}` : ""}` : "Interest group"}</span>
        <span className="ims-chip"><UsersRound size={12} aria-hidden="true" /> {group.memberCount}</span>
        {status && <span className="ims-chip">{status}</span>}
      </div>
      <p className="ims-small ims-muted">{activity(group.lastActivity)}</p>
    </Link>
  );
}

async function Communities({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const { groups, canCreate } = await listGroups(q);
  const cohorts = canCreate ? await listCohorts() : [];
  const mine = groups.filter((g) => g.membership?.status === "ACTIVE");
  const promotions = groups.filter((g) => g.kind === "COHORT" && g.membership?.status !== "ACTIVE");
  const interests = groups.filter((g) => g.kind === "INTEREST" && g.membership?.status !== "ACTIVE");

  return (
    <div className="ims-stack">
      <FlashNotice />
      <header className="ims-page-heading">
        <div><h1>Communities</h1><p>Your IMS promotion and professional interest groups.</p></div>
        <form action="/communities" method="get" className="ims-actions">
          <label className="ims-field"><span className="sr-only">Search groups</span><input name="q" maxLength={80} placeholder="Search groups" defaultValue={q} /></label>
          <button type="submit" className="ims-outline-button">Search</button>
        </form>
      </header>

      {[{ title: "My groups", list: mine, empty: "You have not joined a group yet." },
        { title: "Promotions", list: promotions, empty: "No other promotion groups yet." },
        { title: "Interest groups", list: interests, empty: "No other interest groups yet." }].map((s) => (
        <section key={s.title} aria-label={s.title} className="ims-stack">
          <h2 className="text-lg font-semibold">{s.title}</h2>
          {s.list.length ? <div className="ims-card-grid">{s.list.map((g) => <GroupCard key={g.id} group={g} />)}</div> : <p className="ims-panel ims-empty">{s.empty}</p>}
        </section>
      ))}

      {canCreate && (
        <section className="ims-panel" aria-labelledby="create-group">
          <h2 id="create-group" className="ims-panel-title">Create a group (administrators)</h2>
          <form action={createGroupAction} className="ims-panel-body">
            <div className="ims-form-grid">
              <label className="ims-field">Name<input name="name" required minLength={3} maxLength={80} /></label>
              <label className="ims-field">Type<select name="kind" defaultValue="INTEREST"><option value="INTEREST">Interest group</option><option value="COHORT">Promotion group</option></select></label>
              <label className="ims-field">Promotion (for promotion groups)<select name="cohortId" defaultValue=""><option value="">—</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
              <label className="ims-field">Visibility<select name="visibility" defaultValue="PUBLIC"><option value="PUBLIC">Public to members</option><option value="PRIVATE">Private (request to join)</option></select></label>
            </div>
            <label className="ims-field">Description<textarea name="description" maxLength={1000} /></label>
            <p className="ims-small ims-muted">Promotion groups accept only members whose promotion has been verified. Create promotions from Administration → Verification.</p>
            <div className="ims-actions"><button type="submit" className="ims-primary-button">Create group</button></div>
          </form>
        </section>
      )}
    </div>
  );
}
