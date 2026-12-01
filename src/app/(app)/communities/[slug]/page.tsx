import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarDays, Lock, Megaphone } from "lucide-react";

import { MemberAvatar } from "@/components/members/member-avatar";
import { FlashNotice } from "@/components/network/flash-notice";
import { getGroupPage } from "@/server/communities/service";
import { canManageMember, canPostInGroup } from "@/server/network/policy-core";

import {
  archiveGroupAction,
  createPostAction,
  deletePostAction,
  dismissReportAction,
  joinGroupAction,
  leaveGroupAction,
  removeMemberAction,
  reportPostAction,
  reviewRequestAction,
  setRoleAction,
  transferOwnershipAction,
} from "../actions";

type Props = { params: Promise<{ slug: string }> };

export default function GroupPage(props: Props) {
  return <Suspense fallback={<p role="status" className="ims-empty">Loading group…</p>}><Group {...props} /></Suspense>;
}

const ROLE_LABELS: Record<string, string> = { OWNER: "Owner", ADMIN: "Admin", MODERATOR: "Moderator", MEMBER: "Member" };

function Slug({ slug }: { slug: string }) {
  return <input type="hidden" name="slug" value={slug} />;
}

async function Group({ params }: Props) {
  const { slug } = await params;
  const page = await getGroupPage(slug);
  if (!page) notFound();
  const { group, readable } = page;
  const me = group.membership;
  const active = me?.status === "ACTIVE";
  const canAnnounce = canPostInGroup("ANNOUNCEMENT", me);

  return (
    <div className="ims-stack">
      <FlashNotice />
      <Link prefetch={false} href="/communities" className="ims-text-link">← Communities</Link>
      <section className="ims-panel">
        <div className="ims-profile-hero">
          <div className="ims-grow ims-stack ims-stack-tight">
            <h1>{group.name} {group.visibility === "PRIVATE" && <Lock size={18} aria-label="Private group" className="inline" />}</h1>
            {group.description && <p className="ims-muted">{group.description}</p>}
            <div className="ims-chips">
              <span className="ims-chip ims-chip-strong">{group.kind === "COHORT" ? `Promotion${group.cohortLabel ? ` · ${group.cohortLabel}` : ""}` : "Interest group"}</span>
              <span className="ims-chip">{group.memberCount} members</span>
              {me && <span className="ims-chip">{me.status === "ACTIVE" ? ROLE_LABELS[me.role] : me.status === "PENDING" ? "Request pending" : "Not allowed"}</span>}
            </div>
          </div>
          <div className="ims-actions">
            {!me && (
              <form action={joinGroupAction}><Slug slug={group.slug} />
                <button type="submit" className="ims-primary-button">{group.kind === "INTEREST" && group.visibility === "PRIVATE" ? "Request to join" : "Join group"}</button></form>
            )}
            {(active || me?.status === "PENDING") && me?.role !== "OWNER" && (
              <form action={leaveGroupAction}><Slug slug={group.slug} /><button type="submit" className="ims-outline-button">{active ? "Leave" : "Cancel request"}</button></form>
            )}
            {(me?.role === "OWNER" || page.isPlatformAdmin) && (
              <details className="ims-details"><summary>Archive</summary>
                <form action={archiveGroupAction} className="ims-stack ims-mt-1"><Slug slug={group.slug} />
                  <p className="ims-small ims-muted">Archiving hides the group. Posts are kept for audit.</p>
                  <button type="submit" className="ims-danger-button">Archive group</button></form>
              </details>
            )}
          </div>
        </div>
        {group.kind === "COHORT" && !me && <p className="ims-small ims-muted ims-panel-note">Promotion groups are open to members whose promotion has been verified (My profile → Member verification).</p>}
      </section>

      {!readable ? (
        <p className="ims-panel ims-empty">This group is private. Posts and members are visible to its members only.</p>
      ) : (
        <div className="ims-profile-layout">
          <div className="ims-stack">
            {active && (
              <section className="ims-panel" aria-labelledby="new-post">
                <h2 id="new-post" className="ims-panel-title">Share with the group</h2>
                <form action={createPostAction} className="ims-panel-body"><Slug slug={group.slug} />
                  {canAnnounce && (
                    <div className="ims-form-grid">
                      <label className="ims-field">Type<select name="kind" defaultValue="DISCUSSION"><option value="DISCUSSION">Discussion</option><option value="ANNOUNCEMENT">Announcement</option><option value="EVENT">Event</option></select></label>
                      <label className="ims-field">Event date (events)<input name="eventAt" type="datetime-local" /></label>
                      <label className="ims-field">Event location<input name="eventLocation" maxLength={120} /></label>
                    </div>
                  )}
                  <label className="ims-field">Title (optional)<input name="title" maxLength={120} /></label>
                  <label className="ims-field">Message<textarea name="body" required maxLength={4000} /></label>
                  <div className="ims-actions"><button type="submit" className="ims-primary-button">Publish</button></div>
                </form>
              </section>
            )}

            <section className="ims-panel" aria-label="Posts">
              <h2 className="ims-panel-title">Discussions</h2>
              <div className="ims-list ims-list-top">
                {page.posts.length === 0 ? <p className="ims-empty">No posts yet.{active ? " Start the first discussion." : ""}</p> : page.posts.map((post) => (
                  <article key={post.id} className="ims-post">
                    <div className="ims-actions">
                      <MemberAvatar userId={post.author.userId} displayName={post.author.displayName} hasAvatar={post.author.hasAvatar} version={post.author.avatarVersion} size="sm" />
                      <div className="ims-grow">
                        <Link prefetch={false} href={`/members/${encodeURIComponent(post.author.userId)}`} className="font-semibold">{post.author.displayName}</Link>
                        <p className="ims-small ims-muted">{post.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC</p>
                      </div>
                      {post.kind === "ANNOUNCEMENT" && <span className="ims-chip ims-chip-strong"><Megaphone size={12} aria-hidden="true" /> Announcement</span>}
                      {post.kind === "EVENT" && <span className="ims-chip ims-chip-strong"><CalendarDays size={12} aria-hidden="true" /> Event</span>}
                    </div>
                    {post.title && <h3 className="font-semibold">{post.title}</h3>}
                    {post.eventAt && <p className="ims-small"><strong>{post.eventAt.toISOString().slice(0, 16).replace("T", " ")} UTC</strong>{post.eventLocation ? ` · ${post.eventLocation}` : ""}</p>}
                    <p className="ims-post-body">{post.body}</p>
                    <div className="ims-actions">
                      {post.canDelete && <form action={deletePostAction}><Slug slug={group.slug} /><input type="hidden" name="postId" value={post.id} /><button type="submit" className="ims-text-link">Delete</button></form>}
                      {!post.canDelete && (
                        <details className="ims-details"><summary>Report</summary>
                          <form action={reportPostAction} className="ims-actions ims-mt-1"><Slug slug={group.slug} /><input type="hidden" name="postId" value={post.id} />
                            <select name="reason" aria-label="Reason" className="ims-field"><option value="SPAM">Spam</option><option value="HARASSMENT">Harassment</option><option value="OTHER">Other</option></select>
                            <button type="submit" className="ims-outline-button">Send report</button></form>
                        </details>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>

          <aside className="ims-stack" aria-label="Group members">
            {page.moderator && page.pending.length > 0 && (
              <section className="ims-panel"><h2 className="ims-panel-title">Join requests</h2>
                <div className="ims-list ims-list-top">{page.pending.map((p) => (
                  <div key={p.userId} className="ims-list-row">
                    <span className="ims-grow font-semibold">{p.displayName}</span>
                    <form action={reviewRequestAction}><Slug slug={group.slug} /><input type="hidden" name="userId" value={p.userId} /><input type="hidden" name="decision" value="APPROVE" /><button type="submit" className="ims-primary-button">Accept</button></form>
                    <form action={reviewRequestAction}><Slug slug={group.slug} /><input type="hidden" name="userId" value={p.userId} /><input type="hidden" name="decision" value="REJECT" /><button type="submit" className="ims-outline-button">Decline</button></form>
                  </div>))}</div></section>
            )}
            {page.moderator && page.reports.length > 0 && (
              <section className="ims-panel"><h2 className="ims-panel-title">Reported posts</h2>
                <div className="ims-list ims-list-top">{page.reports.map((r) => (
                  <div key={r.id} className="ims-list-row">
                    <div className="ims-grow"><p className="ims-small"><strong>{r.reason}</strong> · {r.excerpt}</p></div>
                    <form action={deletePostAction}><Slug slug={group.slug} /><input type="hidden" name="postId" value={r.postId} /><button type="submit" className="ims-danger-button">Remove post</button></form>
                    <form action={dismissReportAction}><Slug slug={group.slug} /><input type="hidden" name="reportId" value={r.id} /><button type="submit" className="ims-outline-button">Dismiss</button></form>
                  </div>))}</div></section>
            )}
            <section className="ims-panel"><h2 className="ims-panel-title">Members</h2>
              <div className="ims-list ims-list-top">
                {page.members.map((m) => {
                  const target = { role: m.role, status: "ACTIVE" as const };
                  const manage = canManageMember(me, target, "MEMBER");
                  return (
                    <div key={m.userId} className="ims-list-row">
                      <MemberAvatar userId={m.userId} displayName={m.displayName} hasAvatar={m.hasAvatar} version={m.avatarVersion} size="sm" />
                      <div className="ims-grow">
                        <Link prefetch={false} href={`/members/${encodeURIComponent(m.userId)}`} className="font-semibold ims-truncate block">{m.displayName}</Link>
                        <p className="ims-small ims-muted">{ROLE_LABELS[m.role]}</p>
                      </div>
                      {(manage || (me?.role === "OWNER" && m.role !== "OWNER")) && (
                        <details className="ims-details"><summary>Manage</summary>
                          <div className="ims-stack ims-mt-1">
                            {manage && (
                              <form action={setRoleAction} className="ims-actions"><Slug slug={group.slug} /><input type="hidden" name="userId" value={m.userId} />
                                <select name="role" defaultValue={m.role} aria-label="Role" className="ims-field">{(me?.role === "OWNER" ? ["ADMIN", "MODERATOR", "MEMBER"] : ["MODERATOR", "MEMBER"]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
                                <button type="submit" className="ims-outline-button">Save role</button></form>
                            )}
                            {manage && <form action={removeMemberAction}><Slug slug={group.slug} /><input type="hidden" name="userId" value={m.userId} /><button type="submit" className="ims-outline-button">Remove</button></form>}
                            {manage && <form action={removeMemberAction}><Slug slug={group.slug} /><input type="hidden" name="userId" value={m.userId} /><input type="hidden" name="ban" value="1" /><button type="submit" className="ims-danger-button">Ban</button></form>}
                            {me?.role === "OWNER" && <form action={transferOwnershipAction}><Slug slug={group.slug} /><input type="hidden" name="userId" value={m.userId} /><button type="submit" className="ims-danger-button">Make owner</button></form>}
                          </div>
                        </details>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="ims-small ims-muted ims-panel-note">Group roles do not give access to private messages.</p>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
