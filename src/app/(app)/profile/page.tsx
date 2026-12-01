import Link from "next/link";

import { FlashNotice } from "@/components/network/flash-notice";
import { requireActiveMemberPage } from "@/server/account-state/routing";

import { AvatarUploadForm } from "./avatar-upload-form";
import { ProfessionalEditor } from "./professional-editor";

export default async function ProfilePage() {
  const { profile } = await requireActiveMemberPage();

  return (
    <div className="ims-stack">
      <FlashNotice />
      <header className="ims-page-heading">
        <div>
          <p className="ims-kicker">Member profile</p>
          <h1>Edit profile</h1>
          <p>Your account email and sign-in details are never part of your public profile.</p>
        </div>
        <Link prefetch={false} href="/dashboard" className="ims-outline-button">Back to dashboard</Link>
      </header>

      <section className="ims-panel" aria-label="Profile picture">
        <div className="ims-panel-body ims-avatar-panel">
          <AvatarUploadForm
            userId={profile.userId}
            displayName={profile.displayName}
            hasAvatar={Boolean(profile.avatarUrl)}
            version={profile.updatedAt.toISOString()}
          />
        </div>
      </section>

      <ProfessionalEditor />
    </div>
  );
}
