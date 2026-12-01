import Link from "next/link";
import { BadgeCheck, Eye } from "lucide-react";

import {
  ACADEMIC_STATUS_LABELS,
  ENTRY_KIND_LABELS,
  ENTRY_SECTIONS,
  LANGUAGE_LEVEL_LABELS,
  LINK_LABELS,
  MENTORSHIP_LABELS,
  PROFESSIONAL_STATUS_LABELS,
  VISIBILITY_LABELS,
  formatPeriod,
  isVerified,
} from "@/components/network/labels";
import { getOwnProfessionalProfile, listCohorts, type ProfileEntry } from "@/server/profile/professional";
import { getOwnVerification } from "@/server/profile/verification";

import {
  addLanguageAction,
  deleteEntryAction,
  removeLanguageAction,
  requestVerificationAction,
  saveEntryAction,
  saveLinksAction,
  saveProfileAction,
  saveSkillsAction,
} from "./professional-actions";

function Select({ name, label, value, options, allowEmpty }: { name: string; label: string; value: string | null; options: Record<string, string>; allowEmpty?: string }) {
  return (
    <label className="ims-field">{label}
      <select name={name} defaultValue={value ?? ""}>
        {allowEmpty !== undefined && <option value="">{allowEmpty}</option>}
        {Object.entries(options).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function EntryForm({ entry, kinds }: { entry?: ProfileEntry; kinds: string[] }) {
  return (
    <form action={saveEntryAction} className="ims-stack">
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <div className="ims-form-grid">
        <Select name="kind" label="Type" value={entry?.kind ?? kinds[0]} options={Object.fromEntries(kinds.map((k) => [k, ENTRY_KIND_LABELS[k]]))} />
        <label className="ims-field">Title<input name="title" required maxLength={120} defaultValue={entry?.title ?? ""} /></label>
        <label className="ims-field">Organization<input name="organization" maxLength={120} defaultValue={entry?.organization ?? ""} /></label>
        <label className="ims-field">Location<input name="location" maxLength={120} defaultValue={entry?.location ?? ""} /></label>
        <label className="ims-field">Start year<input name="startYear" type="number" min={1950} max={2100} defaultValue={entry?.startYear ?? ""} /></label>
        <label className="ims-field">Start month<input name="startMonth" type="number" min={1} max={12} defaultValue={entry?.startMonth ?? ""} /></label>
        <label className="ims-field">End year<input name="endYear" type="number" min={1950} max={2100} defaultValue={entry?.endYear ?? ""} /></label>
        <label className="ims-field">End month<input name="endMonth" type="number" min={1} max={12} defaultValue={entry?.endMonth ?? ""} /></label>
      </div>
      <label className="ims-check"><input type="checkbox" name="isCurrent" defaultChecked={entry?.isCurrent ?? false} /> Ongoing</label>
      <label className="ims-field">Description<textarea name="description" maxLength={2000} defaultValue={entry?.description ?? ""} /></label>
      <label className="ims-field">Link (https://)<input name="url" type="url" maxLength={300} defaultValue={entry?.url ?? ""} /></label>
      <div className="ims-actions"><button type="submit" className="ims-primary-button">{entry ? "Save changes" : "Add"}</button></div>
    </form>
  );
}

export async function ProfessionalEditor() {
  const [profile, cohorts, verification] = await Promise.all([getOwnProfessionalProfile(), listCohorts(), getOwnVerification()]);
  const settings = profile.settings!;
  const links = Object.fromEntries((profile.links ?? []).map((l) => [l.kind, l.url]));
  const skillText = (kind: "TECHNICAL" | "SOFT") => profile.skills.filter((s) => s.kind === kind).map((s) => s.name).join(", ");
  const cohortOptions = Object.fromEntries(cohorts.map((c) => [c.id, c.label]));

  return (
    <div className="ims-stack" id="professional">
      <div className="ims-section-heading">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Your profile</h2>
          <p>Everything shown on your member page, in the directory and in communities, according to your privacy settings.</p>
        </div>
        <div className="ims-actions">
          <Link prefetch={false} href={`/members/${encodeURIComponent(profile.userId)}?preview=member`} className="ims-outline-button"><Eye size={14} aria-hidden="true" /> Preview as a member</Link>
          <Link prefetch={false} href={`/members/${encodeURIComponent(profile.userId)}?preview=connection`} className="ims-outline-button"><Eye size={14} aria-hidden="true" /> Preview as a connection</Link>
        </div>
      </div>

      <section className="ims-panel" aria-labelledby="pro-details">
        <h3 id="pro-details" className="ims-panel-title">Profile details</h3>
        <form action={saveProfileAction} className="ims-panel-body">
          <fieldset className="ims-stack"><legend className="ims-form-legend">Identity</legend>
            <div className="ims-form-grid ims-grid-2">
              <label className="ims-field">Display name<input name="displayName" required minLength={2} maxLength={80} defaultValue={profile.displayName} /></label>
              <label className="ims-field">Professional headline<input name="headline" maxLength={120} placeholder="e.g. Data Scientist · Industrial AI" defaultValue={profile.headline ?? ""} /></label>
            </div>
            <label className="ims-field">Bio<textarea name="bio" maxLength={1000} defaultValue={profile.bio ?? ""} /></label>
          </fieldset>
          <fieldset className="ims-stack"><legend className="ims-form-legend">Studies</legend>
            <div className="ims-form-grid">
              <Select name="academicStatus" label="Academic status" value={profile.academicStatus} options={ACADEMIC_STATUS_LABELS} allowEmpty="Not specified" />
              <Select name="cohortId" label="IMS promotion" value={profile.cohortId} options={cohortOptions} allowEmpty={cohorts.length ? "Not specified" : "No promotions yet"} />
              <label className="ims-field">Program<input name="program" maxLength={120} placeholder="IMS" defaultValue={profile.program ?? ""} /></label>
              <label className="ims-field">Enrollment year<input name="enrollmentYear" type="number" min={1950} max={2100} defaultValue={profile.enrollmentYear ?? ""} /></label>
              <label className="ims-field">Graduation year<input name="graduationYear" type="number" min={1950} max={2100} defaultValue={profile.graduationYear ?? ""} /></label>
            </div>
          </fieldset>
          <fieldset className="ims-stack"><legend className="ims-form-legend">Career</legend>
            <div className="ims-form-grid">
              <label className="ims-field">Job title<input name="jobTitle" maxLength={120} defaultValue={profile.jobTitle ?? ""} /></label>
              <label className="ims-field">Company<input name="company" maxLength={120} defaultValue={profile.company ?? ""} /></label>
              <label className="ims-field">Industry<input name="industry" maxLength={80} defaultValue={profile.industry ?? ""} /></label>
              <Select name="professionalStatus" label="Professional status" value={profile.professionalStatus} options={PROFESSIONAL_STATUS_LABELS} allowEmpty="Not specified" />
              <label className="ims-field">City<input name="location" maxLength={120} defaultValue={profile.location ?? ""} /></label>
              <label className="ims-field">Country code<input name="countryCode" maxLength={2} placeholder="MA" defaultValue={profile.countryCode ?? ""} /></label>
              <Select name="mentorship" label="Mentorship" value={profile.mentorship} options={MENTORSHIP_LABELS} allowEmpty="Not specified" />
            </div>
            <div className="ims-checks" role="group" aria-label="Open to">
              <span className="ims-small ims-muted">Open to</span>
              <label className="ims-check"><input type="checkbox" name="openToInternship" defaultChecked={profile.openTo.internship} /> Internships</label>
              <label className="ims-check"><input type="checkbox" name="openToPfe" defaultChecked={profile.openTo.pfe} /> PFE opportunities</label>
              <label className="ims-check"><input type="checkbox" name="openToEmployment" defaultChecked={profile.openTo.employment} /> Employment</label>
              <label className="ims-check"><input type="checkbox" name="openToCollaboration" defaultChecked={profile.openTo.collaboration} /> Professional collaboration</label>
            </div>
          </fieldset>
          <fieldset className="ims-stack"><legend className="ims-form-legend">Privacy</legend>
            <div className="ims-form-grid">
              <Select name="profileVisibility" label="Who can see my profile" value={settings.profileVisibility}
                options={{ MEMBERS: VISIBILITY_LABELS.MEMBERS, CONNECTIONS: VISIBILITY_LABELS.CONNECTIONS, HIDDEN: VISIBILITY_LABELS.HIDDEN }} />
              <Select name="contactVisibility" label="Who can see my links" value={settings.contactVisibility}
                options={{ MEMBERS: VISIBILITY_LABELS.MEMBERS, CONNECTIONS: VISIBILITY_LABELS.CONNECTIONS, PRIVATE: VISIBILITY_LABELS.PRIVATE }} />
              <Select name="messagePermission" label="Who can start a conversation with me" value={settings.messagePermission}
                options={{ MEMBERS: VISIBILITY_LABELS.MEMBERS, CONNECTIONS: VISIBILITY_LABELS.CONNECTIONS }} />
            </div>
            <p className="ims-small ims-muted">Administrators reviewing accounts can still open your profile. Your email address is never shown to other members.</p>
          </fieldset>
          <div className="ims-actions ims-filter-actions"><button type="submit" className="ims-primary-button">Save profile</button></div>
        </form>
      </section>

      {ENTRY_SECTIONS.map((section) => {
        const entries = profile.entries.filter((e) => section.kinds.includes(e.kind));
        return (
          <section key={section.title} className="ims-panel" aria-label={section.title}>
            <h3 className="ims-panel-title">{section.title}</h3>
            <div className="ims-panel-body">
              {entries.length === 0 && <p className="ims-small ims-muted">Nothing added yet.</p>}
              {entries.map((entry) => (
                <div key={entry.id} className="ims-entry">
                  <div className="ims-actions ims-row-between">
                    <div className="ims-grow">
                      <p className="font-semibold">{entry.title}{entry.organization ? ` · ${entry.organization}` : ""}</p>
                      <p className="ims-small ims-muted">{ENTRY_KIND_LABELS[entry.kind]}{formatPeriod(entry) ? ` · ${formatPeriod(entry)}` : ""}</p>
                    </div>
                    <form action={deleteEntryAction}><input type="hidden" name="id" value={entry.id} /><button type="submit" className="ims-danger-button">Remove</button></form>
                  </div>
                  <details className="ims-details"><summary>Edit</summary><EntryForm entry={entry} kinds={section.kinds} /></details>
                </div>
              ))}
              <details className="ims-details"><summary>Add {section.title.toLowerCase()}</summary><EntryForm kinds={section.kinds} /></details>
            </div>
          </section>
        );
      })}

      <section className="ims-panel" aria-labelledby="pro-skills">
        <h3 id="pro-skills" className="ims-panel-title">Skills</h3>
        <form action={saveSkillsAction} className="ims-panel-body">
          <label className="ims-field">Technical skills (comma separated, up to 30)<textarea name="technical" maxLength={1500} defaultValue={skillText("TECHNICAL")} placeholder="Python, SQL, Lean manufacturing" /></label>
          <label className="ims-field">Soft skills (comma separated)<textarea name="soft" maxLength={1500} defaultValue={skillText("SOFT")} placeholder="Leadership, Communication" /></label>
          <div className="ims-actions"><button type="submit" className="ims-primary-button">Save skills</button></div>
        </form>
      </section>

      <div className="ims-form-grid ims-align-start">
        <section className="ims-panel" aria-labelledby="pro-languages">
          <h3 id="pro-languages" className="ims-panel-title">Languages</h3>
          <div className="ims-panel-body">
            {profile.languages.length === 0 && <p className="ims-small ims-muted">No languages yet.</p>}
            {profile.languages.map((l) => (
              <form key={l.language} action={removeLanguageAction} className="ims-actions ims-row-between">
                <span>{l.language} <span className="ims-muted ims-small">· {LANGUAGE_LEVEL_LABELS[l.level]}</span></span>
                <input type="hidden" name="language" value={l.language} />
                <button type="submit" className="ims-danger-button">Remove</button>
              </form>
            ))}
            <form action={addLanguageAction} className="ims-form-grid">
              <label className="ims-field">Language<input name="language" required minLength={2} maxLength={40} /></label>
              <Select name="level" label="Level" value="FLUENT" options={LANGUAGE_LEVEL_LABELS} />
              <div className="ims-actions ims-align-end"><button type="submit" className="ims-outline-button">Add language</button></div>
            </form>
          </div>
        </section>

        <section className="ims-panel" aria-labelledby="pro-links">
          <h3 id="pro-links" className="ims-panel-title">Professional links</h3>
          <form action={saveLinksAction} className="ims-panel-body">
            {(["LINKEDIN", "GITHUB", "PORTFOLIO"] as const).map((kind) => (
              <label key={kind} className="ims-field">{LINK_LABELS[kind]}<input name={kind} type="url" maxLength={300} placeholder="https://" defaultValue={links[kind] ?? ""} /></label>
            ))}
            <div className="ims-actions"><button type="submit" className="ims-primary-button">Save links</button></div>
          </form>
        </section>
      </div>

      <section className="ims-panel" aria-labelledby="pro-verification">
        <h3 id="pro-verification" className="ims-panel-title">Member verification</h3>
        <div className="ims-panel-body">
          {isVerified(verification.status) ? (
            <p className="ims-badge-verified"><BadgeCheck size={16} aria-hidden="true" /> Verified {verification.status === "VERIFIED_STUDENT" ? "student" : "graduate"}{verification.cohortLabel ? ` · ${verification.cohortLabel}` : ""}</p>
          ) : verification.status === "PENDING" ? (
            <p>Your request is under review by an administrator.</p>
          ) : (
            <p className="ims-small ims-muted">Verification confirms your IMS status and promotion. It is required to join your promotion group. Your declared promotion alone never makes you verified.</p>
          )}
          {verification.reviewNote && <p className="ims-small">Last review: {verification.reviewNote}</p>}
          {verification.status !== "PENDING" && (
            <details className="ims-details"><summary>{isVerified(verification.status) ? "Request an update (for example after graduating)" : "Request verification"}</summary>
              <form action={requestVerificationAction} className="ims-stack">
                <div className="ims-form-grid">
                  <Select name="claimedStatus" label="I am" value={profile.academicStatus ?? "GRADUATE"} options={ACADEMIC_STATUS_LABELS} />
                  <Select name="claimedCohortId" label="Promotion" value={profile.cohortId} options={cohortOptions} allowEmpty="Not listed" />
                </div>
                <label className="ims-field">How can an administrator confirm it? (student ID year, diploma, institutional email…)<textarea name="evidence" required minLength={10} maxLength={1000} /></label>
                <p className="ims-small ims-muted">Do not paste identity document numbers. An administrator may contact you through a trusted channel.</p>
                <div className="ims-actions"><button type="submit" className="ims-primary-button">Send request</button></div>
              </form>
            </details>
          )}
        </div>
      </section>
    </div>
  );
}
