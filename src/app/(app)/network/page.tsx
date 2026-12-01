import Link from "next/link";
import { Suspense } from "react";

import { MemberAvatar } from "@/components/members/member-avatar";
import { ConnectionControls, type ConnectionState } from "@/components/network/connection-controls";
import { FlashNotice } from "@/components/network/flash-notice";
import { requireActiveMemberPage } from "@/server/account-state/routing";
import { getMyNetwork, type NetworkMember } from "@/server/network/connections";

import { toggleSavedAction, unblockAction } from "./actions";

export default function NetworkPage() {
  return <Suspense fallback={<p role="status" className="ims-empty">Loading your network…</p>}><Network /></Suspense>;
}

function MemberRow({ member, children }: { member: NetworkMember; children?: React.ReactNode }) {
  return (
    <div className="ims-list-row">
      <MemberAvatar userId={member.userId} displayName={member.displayName} hasAvatar={member.hasAvatar} version={member.avatarVersion} size="sm" />
      <div className="ims-grow">
        <Link prefetch={false} href={`/members/${encodeURIComponent(member.userId)}`} className="font-semibold">{member.displayName}</Link>
        {member.headline && <p className="ims-small ims-muted ims-truncate">{member.headline}</p>}
        {member.message && <p className="ims-small ims-mt-1">“{member.message}”</p>}
      </div>
      {children}
    </div>
  );
}

function Section({ title, empty, members, state }: { title: string; empty: string; members: NetworkMember[]; state: ConnectionState }) {
  return (
    <section className="ims-panel" aria-label={title}>
      <h2 className="ims-panel-title">{title} <span className="ims-muted ims-small">({members.length})</span></h2>
      <div className="ims-list ims-list-top">
        {members.length === 0 ? <p className="ims-empty">{empty}</p> : members.map((m) => (
          <MemberRow key={m.userId} member={m}><ConnectionControls target={m.userId} state={state} returnTo="network" /></MemberRow>
        ))}
      </div>
    </section>
  );
}

async function Network() {
  await requireActiveMemberPage();
  const network = await getMyNetwork();
  return (
    <div className="ims-stack">
      <FlashNotice />
      <header className="ims-page-heading">
        <div><h1>My network</h1><p>Connection requests, your connections, saved members and blocked members.</p></div>
        <Link prefetch={false} href="/members" className="ims-outline-button">Find members</Link>
      </header>
      <Section title="Requests received" empty="No pending requests." members={network.incoming} state="INCOMING" />
      <Section title="Connections" empty="No connections yet. Find members in the directory and send a request." members={network.connections} state="CONNECTED" />
      <Section title="Requests sent" empty="No requests waiting for an answer." members={network.outgoing} state="OUTGOING" />
      <section className="ims-panel" aria-label="Saved members">
        <h2 className="ims-panel-title">Saved members <span className="ims-muted ims-small">({network.saved.length})</span></h2>
        <div className="ims-list ims-list-top">
          {network.saved.length === 0 ? <p className="ims-empty">Save members from the directory to find them again quickly.</p>
            : network.saved.map((m) => <MemberRow key={m.userId} member={m}><form action={toggleSavedAction}><input type="hidden" name="target" value={m.userId} /><input type="hidden" name="return" value="network" /><button type="submit" className="ims-outline-button">Remove</button></form></MemberRow>)}
        </div>
      </section>
      <section className="ims-panel" aria-label="Blocked members">
        <h2 className="ims-panel-title">Blocked members</h2>
        <div className="ims-list ims-list-top">
          {network.blocked.length === 0 ? <p className="ims-empty">You have not blocked anyone.</p> : network.blocked.map((m) => (
            <div key={m.userId} className="ims-list-row">
              <span className="ims-grow font-semibold">{m.displayName}</span>
              <form action={unblockAction}><input type="hidden" name="target" value={m.userId} /><button type="submit" className="ims-outline-button">Unblock</button></form>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
