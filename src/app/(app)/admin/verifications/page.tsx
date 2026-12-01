import { Suspense } from "react";

import { FlashNotice } from "@/components/network/flash-notice";
import { ACADEMIC_STATUS_LABELS } from "@/components/network/labels";
import { requireAdminPage } from "@/server/account-state/routing";
import { listCohorts } from "@/server/profile/professional";
import { listVerificationQueue } from "@/server/profile/verification";

import { AdminNav } from "../admin-nav";
import { createCohortAction, decideVerificationAction } from "./actions";

export default function VerificationsPage() {
  return <Suspense fallback={<p role="status" className="ims-empty">Loading verification queue…</p>}><Verifications /></Suspense>;
}

async function Verifications() {
  await requireAdminPage();
  const [queue, cohorts] = await Promise.all([listVerificationQueue(), listCohorts()]);
  return (
    <div className="ims-admin-workspace ims-stack">
      <AdminNav />
      <FlashNotice />
      <header className="ims-page-heading"><div><h1>Verification</h1><p>Confirm members&apos; IMS status and promotion. Self-declared information never verifies a member by itself.</p></div></header>

      <section className="ims-panel" aria-label="Pending requests">
        <h2 className="ims-panel-title">Pending requests ({queue.length})</h2>
        <div className="ims-list ims-list-top">
          {queue.length === 0 ? <p className="ims-empty">No verification requests.</p> : queue.map((r) => (
            <div key={r.userId} className="ims-post">
              <p><strong>{r.displayName}</strong> <span className="ims-muted ims-small">· {r.email}</span></p>
              <p className="ims-small">Claims: {ACADEMIC_STATUS_LABELS[r.claimedStatus]}{r.cohortLabel ? ` · ${r.cohortLabel}` : " · promotion not listed"}</p>
              <p className="ims-post-body ims-small">{r.evidence}</p>
              <p className="ims-small ims-muted">Confirm through an independent, trusted channel before approving.</p>
              <div className="ims-actions">
                <form action={decideVerificationAction}><input type="hidden" name="userId" value={r.userId} /><input type="hidden" name="decision" value="APPROVE" /><button type="submit" className="ims-primary-button">Approve</button></form>
                <form action={decideVerificationAction} className="ims-actions"><input type="hidden" name="userId" value={r.userId} /><input type="hidden" name="decision" value="REJECT" />
                  <label className="ims-field"><span className="sr-only">Reason</span><input name="note" required minLength={3} maxLength={300} placeholder="Reason shown to the member" /></label>
                  <button type="submit" className="ims-danger-button">Reject</button></form>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="ims-panel" aria-label="Promotions">
        <h2 className="ims-panel-title">Promotions ({cohorts.length})</h2>
        <div className="ims-panel-body">
          <div className="ims-chips">{cohorts.map((c) => <span key={c.id} className="ims-chip">{c.label}{c.graduationYear ? ` · ${c.graduationYear}` : ""}</span>)}</div>
          <form action={createCohortAction} className="ims-form-grid">
            <label className="ims-field">Name<input name="label" required minLength={2} maxLength={60} placeholder="IMS 2026" /></label>
            <label className="ims-field">Enrollment year<input name="enrollmentYear" type="number" min={1950} max={2100} /></label>
            <label className="ims-field">Graduation year<input name="graduationYear" type="number" min={1950} max={2100} /></label>
            <div className="ims-actions ims-align-end"><button type="submit" className="ims-primary-button">Add promotion</button></div>
          </form>
        </div>
      </section>
    </div>
  );
}
