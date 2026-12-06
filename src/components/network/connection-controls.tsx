import Link from "next/link";
import { Bookmark, BookmarkCheck, Check, Ellipsis, UserMinus, UserPlus, UserRoundPen, X } from "lucide-react";

import {
  acceptAction,
  cancelAction,
  connectAction,
  declineAction,
  removeConnectionAction,
  toggleSavedAction,
} from "@/app/(app)/network/actions";

export type ConnectionState = "NONE" | "CONNECTED" | "OUTGOING" | "INCOMING" | "SELF";

function Hidden({ target, returnTo }: { target: string; returnTo: string }) {
  return <><input type="hidden" name="target" value={target} /><input type="hidden" name="return" value={returnTo} /></>;
}

/** Connection status and actions, rendered the same way everywhere. Server-side checks are authoritative. */
/**
 * `compact` is the directory-card layout: one main action, Save as an icon button,
 * and the destructive "Remove connection" tucked into an options menu.
 */
export function ConnectionControls({ target, state, returnTo, saved, withMessage = false, compact = false }: {
  target: string; state: ConnectionState; returnTo: "member" | "directory" | "network"; saved?: boolean; withMessage?: boolean; compact?: boolean;
}) {
  if (state === "SELF") return compact
    ? <div className="ims-actions"><Link prefetch={false} href="/profile" className="ims-outline-button"><UserRoundPen size={14} aria-hidden="true" /> Edit your profile</Link></div>
    : <span className="ims-chip">This is you</span>;
  return (
    <div className={compact ? "ims-actions ims-card-actions" : "ims-actions"}>
      {state === "CONNECTED" && (
        <>
          <span className="ims-chip ims-chip-strong"><Check size={12} aria-hidden="true" /> Connected</span>
          {compact ? (
            <details className="ims-menu">
              <summary className="ims-icon-button" aria-label="Connection options" title="Connection options"><Ellipsis size={18} aria-hidden="true" /></summary>
              <div className="ims-menu-panel">
                <form action={removeConnectionAction}><Hidden target={target} returnTo={returnTo} />
                  <button type="submit" className="ims-menu-item ims-menu-danger"><UserMinus size={14} aria-hidden="true" /> Remove connection</button></form>
              </div>
            </details>
          ) : (
            <form action={removeConnectionAction}><Hidden target={target} returnTo={returnTo} />
              <button type="submit" className="ims-outline-button" aria-label="Remove connection"><UserMinus size={14} aria-hidden="true" /> Remove</button></form>
          )}
        </>
      )}
      {state === "OUTGOING" && (
        <>
          <span className="ims-chip">Request sent</span>
          <form action={cancelAction}><Hidden target={target} returnTo={returnTo} /><button type="submit" className="ims-outline-button">Cancel request</button></form>
        </>
      )}
      {state === "INCOMING" && (
        <>
          <form action={acceptAction}><Hidden target={target} returnTo={returnTo} /><button type="submit" className="ims-primary-button"><Check size={14} aria-hidden="true" /> Accept</button></form>
          <form action={declineAction}><Hidden target={target} returnTo={returnTo} /><button type="submit" className="ims-outline-button"><X size={14} aria-hidden="true" /> Decline</button></form>
        </>
      )}
      {state === "NONE" && (withMessage ? (
        <details className="ims-details"><summary className="ims-primary-button"><UserPlus size={14} aria-hidden="true" /> Connect</summary>
          <form action={connectAction} className="ims-stack ims-mt-1"><Hidden target={target} returnTo={returnTo} />
            <label className="ims-field">Add a short note (optional)<textarea name="message" maxLength={300} placeholder="Hello, I am also an IMS graduate…" /></label>
            <div className="ims-actions"><button type="submit" className="ims-primary-button">Send request</button></div>
          </form>
        </details>
      ) : (
        /* On directory cards Connect is a quiet button so names, not eight blue buttons, lead the eye. */
        <form action={connectAction}><Hidden target={target} returnTo={returnTo} /><button type="submit" className={compact ? "ims-outline-button ims-connect" : "ims-primary-button"}><UserPlus size={14} aria-hidden="true" /> Connect</button></form>
      ))}
      {saved !== undefined && (
        <form action={toggleSavedAction}><Hidden target={target} returnTo={returnTo} />
          <button type="submit" className={compact ? "ims-icon-button ims-save-toggle" : "ims-outline-button"} aria-pressed={saved} aria-label={saved ? "Remove from saved members" : "Save member"} title={compact ? (saved ? "Saved" : "Save member") : undefined}>
            {saved ? <BookmarkCheck size={compact ? 18 : 14} aria-hidden="true" /> : <Bookmark size={compact ? 18 : 14} aria-hidden="true" />}{!compact && (saved ? "Saved" : "Save")}
          </button></form>
      )}
    </div>
  );
}
