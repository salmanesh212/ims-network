import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, ShieldCheck, Clock, Activity } from "lucide-react";
import { getAdminMetrics } from "@/server/account-state/admin-metrics";
import { AdminNav } from "../(app)/admin/admin-nav";

export default function AdminPage() {
  return <Suspense fallback={<div className="ims-panel ims-empty" role="status">Loading administration…</div>}><Overview /></Suspense>;
}
async function Overview() {
  const { counts, actorRole } = await getAdminMetrics();
  const pending = counts.find(row => row.status === "PENDING_APPROVAL")?.total ?? 0;
  const active = counts.find(row => row.status === "ACTIVE")?.total ?? 0;
  const restricted = counts.filter(row => row.status === "SUSPENDED" || row.status === "REJECTED").reduce((sum,row) => sum + row.total,0);
  const stats = [
    { label: "Active members", value: active, href: "/admin/accounts?status=ACTIVE", icon: Activity },
    { label: "Pending approval", value: pending, href: "/admin/accounts?status=PENDING_APPROVAL", icon: Clock },
    { label: "Restricted accounts", value: restricted, href: "/admin/accounts", icon: ShieldCheck },
  ];
  return <div className="ims-admin-workspace"><AdminNav/><header className="ims-page-heading"><div><h1>Administration</h1><p>Manage membership and review new accounts.</p></div><span className="ims-role-label"><ShieldCheck size={15} aria-hidden="true"/>{actorRole}</span></header>
    <section className="ims-metrics" aria-label="Account metrics">{stats.map(({label,value,href,icon:Icon}) => <Link key={label} prefetch={false} href={href} className="ims-metric ims-metric-action"><div className="ims-metric-label">{label}<Icon size={18} aria-hidden="true"/></div><strong>{value}</strong></Link>)}</section>
    <section className="ims-panel"><div className="ims-section-heading"><h2>Review queue</h2><Clock size={18} aria-hidden="true"/></div><div className="ims-profile-summary"><p>{pending ? `${pending} account${pending === 1 ? " is" : "s are"} awaiting review.` : "No accounts awaiting approval."}</p><Link prefetch={false} href="/admin/accounts?status=PENDING_APPROVAL" className="ims-outline-button">Open approval queue <ArrowRight size={15} aria-hidden="true"/></Link>{actorRole === "OWNER" && <p>Manage administrator privileges from account details.</p>}<Link prefetch={false} href="/admin/audit" className="ims-text-link">Open audit log <ArrowRight size={14} aria-hidden="true"/></Link></div></section></div>;
}
