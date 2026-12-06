import { Suspense } from "react";
import DashboardLoading from "./loading";
import Link from "next/link";
import { ArrowRight, UsersRound, MessageCircle, UserRound } from "lucide-react";
import { requireActiveMemberPage } from "@/server/account-state/routing";
import { listActiveMembers } from "@/server/members";
import { MemberDirectoryRateLimitError } from "@/server/members/search-rate-limit";
import { getConversationInbox } from "@/server/messaging/inbox";
import { MessagingReadBudgetError } from "@/server/messaging/read-budget";
import { MemberAvatar } from "@/components/members/member-avatar";
import { MemberDirectoryTable } from "@/components/members/member-directory-table";

type DashboardProps = { searchParams: Promise<{ snapshot?: string | string[] }> };
export default function DashboardPage(props: DashboardProps) {
  return <Suspense fallback={<DashboardLoading/>}><DashboardContent {...props}/></Suspense>;
}
async function DashboardContent({ searchParams }: DashboardProps) {
  const { session, profile } = await requireActiveMemberPage();
  // One bounded directory and inbox service call per normal render, no background refresh.
  // `?snapshot=0` still skips both reads for anyone who wants to minimize hosted reads.
  const snapshot = (await searchParams).snapshot !== "0";
  const [directory, inbox] = snapshot ? await Promise.all([
    listActiveMembers({}).catch((error: unknown) => { if (error instanceof MemberDirectoryRateLimitError) return null; throw error; }),
    getConversationInbox().catch((error: unknown) => { if (error instanceof MessagingReadBudgetError) return null; throw error; }),
  ]) : [null, null];
  const members = directory?.members ?? [];
  const conversations = inbox?.conversations ?? [];
  const fields = [profile.displayName, profile.program, profile.graduationYear, profile.bio];
  const completed = fields.filter(value => value !== null && String(value).trim() !== "").length;
  const percent = Math.round(completed / fields.length * 100);
  const unread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);
  const stats = [
    { label: "Alumni", value: directory ? members.length : "—", icon: UsersRound },
    { label: "Unread messages", value: inbox ? unread : "—", icon: MessageCircle },
    { label: "Profile completion", value: `${percent}%`, icon: UserRound },
  ];
  return <div className="ims-overview">
    <header className="ims-page-heading"><div><h1>Welcome, {profile.displayName || session.user.name}</h1><p>Your ESITH IMS alumni community at a glance.</p></div><div className="ims-heading-actions"><Link href={snapshot ? "/dashboard?snapshot=0" : "/dashboard"} prefetch={false} className="ims-text-link ims-snapshot-toggle">{snapshot ? "Compact view" : "Load community snapshot"}</Link><Link href="/members" prefetch={false} className="ims-outline-button">Explore directory <ArrowRight size={15} aria-hidden="true"/></Link></div></header>
    <div className="ims-overview-grid">
      <div className="ims-overview-main">
        <section className="ims-metrics" aria-label="Workspace snapshot">{stats.map(({ label,value,icon:Icon }) => <div className="ims-metric" key={label}><div className="ims-metric-label">{label}<Icon size={18} aria-hidden="true"/></div><strong>{value}</strong></div>)}</section>
        <section aria-labelledby="discovery-heading"><div className="ims-section-heading ims-section-outside"><h2 id="discovery-heading">Alumni</h2><Link href="/members" prefetch={false} className="ims-text-link">View directory <ArrowRight size={14} aria-hidden="true"/></Link></div>{directory ? <MemberDirectoryTable members={members.slice(0,3)} showAvatars={true}/> : <div className="ims-panel ims-empty">{snapshot ? "Directory temporarily limited. Try again shortly." : "Browse the directory to find fellow alumni."}</div>}</section>
      </div>
      <aside className="ims-overview-side" aria-label="Your workspace activity">
        <section className="ims-panel"><div className="ims-section-heading"><h2>Messages</h2><Link href="/messages" prefetch={false} className="ims-text-link">View all <ArrowRight size={14} aria-hidden="true"/></Link></div>{!inbox ? <p className="ims-empty">{snapshot ? "Inbox temporarily limited." : "Open Messages to see your conversations."}</p> : !conversations.length ? <div className="ims-empty ims-empty-action"><p>No conversations yet.</p><Link href="/members" prefetch={false} className="ims-outline-button">Find someone to message <ArrowRight size={15} aria-hidden="true"/></Link></div> : <div className="ims-inbox-list">{conversations.slice(0,3).map(c => <Link key={c.conversationId} href={`/messages?c=${encodeURIComponent(c.conversationId)}`} prefetch={false} className="ims-inbox-row"><MemberAvatar userId={c.otherMember.id} displayName={c.otherMember.displayName} hasAvatar={c.otherMember.hasAvatar} version={c.otherMember.avatarVersion} size="sm"/><div className="ims-inbox-copy"><strong>{c.otherMember.displayName}</strong><span>{c.lastMessage ? `${c.lastMessage.senderUserId === session.user.id ? "You: " : ""}${c.lastMessage.body}` : "No messages yet"}</span></div>{c.unreadCount > 0 && <span className="ims-unread" aria-label={`${c.unreadCount} unread`}>{c.unreadCount}</span>}</Link>)}</div>}</section>
        <section className="ims-panel"><div className="ims-section-heading"><h2>Your profile</h2><Link href="/profile" prefetch={false} className="ims-text-link">Edit <ArrowRight size={14} aria-hidden="true"/></Link></div><div className="ims-profile-summary"><div className="ims-person"><MemberAvatar userId={profile.userId} displayName={profile.displayName} hasAvatar={Boolean(profile.avatarUrl)} version={profile.updatedAt.toISOString()} size="md"/><div className="min-w-0"><strong className="block truncate">{profile.displayName}</strong><p>{profile.program || "ESITH IMS"}{profile.graduationYear ? ` · ${profile.graduationYear}` : ""}</p></div></div><div className="ims-progress-label"><span>Profile completion</span><strong>{percent}%</strong></div><progress className="ims-progress" value={completed} max={fields.length} aria-label="Profile completion"/></div></section>
      </aside>
    </div>
  </div>;
}
