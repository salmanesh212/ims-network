import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeCheck, Ban, ExternalLink, MapPin } from "lucide-react";

import { MemberAvatar } from "@/components/members/member-avatar";
import { ConnectionControls, type ConnectionState } from "@/components/network/connection-controls";
import { FlashNotice } from "@/components/network/flash-notice";
import {
  ACADEMIC_STATUS_LABELS,
  ENTRY_KIND_LABELS,
  ENTRY_SECTIONS,
  LANGUAGE_LEVEL_LABELS,
  LINK_LABELS,
  MENTORSHIP_LABELS,
  PROFESSIONAL_STATUS_LABELS,
  formatPeriod,
  isVerified,
} from "@/components/network/labels";
import { getProfileView } from "@/server/profile/professional";
import { blockAction } from "@/app/(app)/network/actions";

import { startMemberConversation } from "./actions";
import { StartChatSubmit } from "./start-chat-submit";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ preview?: string | string[] }> };

export default function MemberProfilePage(props: Props) {
  return <Suspense fallback={<p role="status" className="ims-empty">Loading profile…</p>}><MemberProfile {...props} /></Suspense>;
}

async function MemberProfile({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const previewAs = query.preview === "member" || query.preview === "connection" ? query.preview : undefined;
  const view = await getProfileView(id, previewAs);
  if (!view) notFound();
  const { relation, profile } = view;
  const preview = Boolean(previewAs) && !relation.self;
  const state: ConnectionState = relation.self ? "SELF" : relation.connected ? "CONNECTED"
    : relation.connection?.status === "PENDING" ? (relation.connection.requestedBy === profile.userId ? "INCOMING" : "OUTGOING") : "NONE";

  const actions = preview ? null : (
    <div className="ims-stack">
      <ConnectionControls target={profile.userId} state={state} returnTo="member" saved={relation.self ? undefined : relation.saved} withMessage />
      {!relation.self && (
        <div className="ims-actions">
          {view.canMessage && (
            <form action={startMemberConversation.bind(null, profile.userId)}><StartChatSubmit /></form>
          )}
          {!view.canMessage && <span className="ims-small ims-muted">This member accepts new conversations from connections only.</span>}
          <details className="ims-details"><summary>More</summary>
            <form action={blockAction} className="ims-stack ims-mt-1">
              <input type="hidden" name="target" value={profile.userId} /><input type="hidden" name="return" value="member" />
              <p className="ims-small ims-muted">Blocking removes any connection, hides you from each other and stops messages.</p>
              <button type="submit" className="ims-danger-button"><Ban size={14} aria-hidden="true" /> Block member</button>
            </form>
          </details>
        </div>
      )}
      {relation.self && !preview && <Link prefetch={false} href="/profile#professional" className="ims-outline-button">Edit profile</Link>}
    </div>
  );

  const header = (
    <section className="ims-panel">
      {preview && <p className="ims-flash ims-flash-success ims-panel-note ims-mt-1">Preview: this is how {previewAs === "connection" ? "a connection" : "another member"} sees your profile. <Link prefetch={false} href="/profile" className="ims-text-link">Back to editing</Link></p>}
      <div className="ims-profile-hero">
        <span className="ims-hero-avatar"><MemberAvatar userId={profile.userId} displayName={profile.displayName} hasAvatar={profile.hasAvatar} version={profile.avatarVersion} size="lg" /></span>
        <div className="ims-grow ims-stack ims-stack-tight">
          <h1>{profile.displayName}</h1>
          {profile.headline && <p className="ims-headline">{profile.headline}</p>}
          {view.access === "full" && (
            <div className="ims-chips">
              {isVerified(view.profile.verification.status) && <span className="ims-badge-verified"><BadgeCheck size={15} aria-hidden="true" /> Verified {view.profile.verification.status === "VERIFIED_STUDENT" ? "student" : "graduate"}{view.profile.verification.verifiedCohortLabel ? ` · ${view.profile.verification.verifiedCohortLabel}` : ""}</span>}
              {view.profile.cohortLabel && view.profile.cohortLabel !== view.profile.verification.verifiedCohortLabel && <span className="ims-chip ims-chip-strong">{view.profile.cohortLabel}</span>}
              {view.profile.academicStatus && <span className="ims-chip">{ACADEMIC_STATUS_LABELS[view.profile.academicStatus]}</span>}
              {(view.profile.location || view.profile.countryCode) && <span className="ims-chip"><MapPin size={12} aria-hidden="true" />{[view.profile.location, view.profile.countryCode].filter(Boolean).join(", ")}</span>}
            </div>
          )}
        </div>
        {actions}
      </div>
    </section>
  );

  if (view.access === "limited") {
    return (
      <div className="ims-stack">
        <FlashNotice />
        {header}
        <p className="ims-panel ims-empty">{profile.displayName} shares their full profile with connections only. Send a connection request to see it.</p>
      </div>
    );
  }

  const p = view.profile;
  const openTo = [p.openTo.internship && "Internships", p.openTo.pfe && "PFE opportunities", p.openTo.employment && "Employment", p.openTo.collaboration && "Collaboration"].filter(Boolean) as string[];
  const current = [p.jobTitle, p.company].filter(Boolean).join(" · ");

  return (
    <div className="ims-stack">
      <FlashNotice />
      <Link prefetch={false} href="/members" className="ims-text-link">← Directory</Link>
      {header}
      <div className="ims-profile-layout">
        <div className="ims-stack">
          {(p.bio || current) && (
            <section className="ims-panel" aria-labelledby="about">
              <h2 id="about" className="ims-panel-title">About</h2>
              <div className="ims-panel-body">
                {current && <p className="font-medium">{current}{p.industry ? <span className="ims-muted"> · {p.industry}</span> : null}</p>}
                {p.bio && <p className="ims-post-body">{p.bio}</p>}
              </div>
            </section>
          )}
          {ENTRY_SECTIONS.map((section) => {
            const entries = p.entries.filter((e) => section.kinds.includes(e.kind));
            if (entries.length === 0) return null;
            return (
              <section key={section.title} className="ims-panel" aria-label={section.title}>
                <h2 className="ims-panel-title">{section.title}</h2>
                <div className="ims-panel-body ims-timeline">
                  {entries.map((e) => (
                    <article key={e.id} className="ims-timeline-item">
                      <h3>{e.title}</h3>
                      <p>{[e.organization, e.location].filter(Boolean).join(" · ")}</p>
                      <p className="ims-small ims-muted">{section.kinds.length > 1 ? `${ENTRY_KIND_LABELS[e.kind]} · ` : ""}{formatPeriod(e)}</p>
                      {e.description && <p className="ims-post-body ims-mt-1">{e.description}</p>}
                      {e.url && <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="ims-text-link">View <ExternalLink size={12} aria-hidden="true" /></a>}
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
          {p.entries.length === 0 && !p.bio && <p className="ims-panel ims-empty">{relation.self ? "Add your experience, education and projects from your profile page." : "This member has not added professional details yet."}</p>}
        </div>

        <aside className="ims-stack" aria-label="Profile details">
          <section className="ims-panel">
            <h2 className="ims-panel-title">Details</h2>
            <dl className="ims-panel-body ims-small ims-details-grid">
              {p.professionalStatus && <div><dt className="ims-muted">Status</dt><dd>{PROFESSIONAL_STATUS_LABELS[p.professionalStatus]}</dd></div>}
              {p.enrollmentYear && <div><dt className="ims-muted">Enrolled</dt><dd>{p.enrollmentYear}</dd></div>}
              {p.graduationYear && <div><dt className="ims-muted">Graduation</dt><dd>{p.graduationYear}</dd></div>}
              {p.program && <div><dt className="ims-muted">Program</dt><dd>{p.program}</dd></div>}
              {p.mentorship && <div><dt className="ims-muted">Mentorship</dt><dd>{MENTORSHIP_LABELS[p.mentorship] ?? p.mentorship}</dd></div>}
            </dl>
          </section>
          {openTo.length > 0 && (
            <section className="ims-panel"><h2 className="ims-panel-title">Open to</h2>
              <div className="ims-panel-body ims-chips">{openTo.map((o) => <span key={o} className="ims-chip ims-chip-strong">{o}</span>)}</div></section>
          )}
          {p.skills.length > 0 && (
            <section className="ims-panel"><h2 className="ims-panel-title">Skills</h2>
              <div className="ims-panel-body">
                {(["TECHNICAL", "SOFT"] as const).map((kind) => {
                  const list = p.skills.filter((s) => s.kind === kind);
                  return list.length ? <div key={kind} className="ims-stack ims-stack-tight"><p className="ims-small ims-muted">{kind === "TECHNICAL" ? "Technical" : "Soft skills"}</p>
                    <div className="ims-chips">{list.map((s) => <Link key={s.name} prefetch={false} href={`/members?skills=${encodeURIComponent(s.name)}`} className="ims-chip">{s.name}</Link>)}</div></div> : null;
                })}
              </div></section>
          )}
          {p.languages.length > 0 && (
            <section className="ims-panel"><h2 className="ims-panel-title">Languages</h2>
              <ul className="ims-panel-body ims-small">{p.languages.map((l) => <li key={l.language}>{l.language} <span className="ims-muted">· {LANGUAGE_LEVEL_LABELS[l.level]}</span></li>)}</ul></section>
          )}
          {p.links && p.links.length > 0 && (
            <section className="ims-panel"><h2 className="ims-panel-title">Links</h2>
              <ul className="ims-panel-body">{p.links.map((l) => <li key={l.kind}><a href={l.url} target="_blank" rel="noopener noreferrer nofollow me" className="ims-text-link">{LINK_LABELS[l.kind] ?? l.kind} <ExternalLink size={12} aria-hidden="true" /></a></li>)}</ul></section>
          )}
        </aside>
      </div>
    </div>
  );
}
