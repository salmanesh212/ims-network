import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, X } from "lucide-react";

import { MemberAvatar } from "@/components/members/member-avatar";
import { ConnectionControls } from "@/components/network/connection-controls";
import { FlashNotice } from "@/components/network/flash-notice";
import { MENTORSHIP_LABELS, PROFESSIONAL_STATUS_LABELS } from "@/components/network/labels";
import { MemberDirectoryRateLimitError } from "@/server/members/search-rate-limit";
import { listCohorts } from "@/server/profile/professional";
import {
  InvalidDirectorySearchError,
  parseDirectoryQuery,
  recentlyJoined,
  searchDirectory,
  type DirectoryQuery,
} from "@/server/directory/search";

type SearchParams = Record<string, string | string[] | undefined>;

const FILTER_LABELS: Partial<Record<keyof DirectoryQuery, string>> = {
  q: "Search", cohort: "Promotion", year: "Graduated", enrollment: "Enrolled", company: "Company", industry: "Industry",
  title: "Job title", location: "City", country: "Country", skills: "Skills", status: "Status", academic: "Academic status",
  mentorship: "Mentorship", open: "Open to", saved: "Saved", verified: "Verified",
};

export default function MembersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <Suspense fallback={<p role="status" className="ims-empty">Loading directory…</p>}><Directory searchParams={searchParams} /></Suspense>;
}

function toParams(query: DirectoryQuery, overrides: Partial<Record<keyof DirectoryQuery, string | undefined>> = {}) {
  const nextParams = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, ...overrides })) {
    if (value === undefined || value === null || value === "" || (key === "sort" && value === "name") || (key === "page" && value === 1)) continue;
    nextParams.set(key, value === true ? "1" : String(value));
  }
  return nextParams;
}

async function Directory({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  let query: DirectoryQuery;
  try {
    query = parseDirectoryQuery(params);
  } catch (error) {
    if (!(error instanceof InvalidDirectorySearchError)) throw error;
    return <section className="ims-panel ims-panel-body"><h1 className="text-xl font-semibold">Invalid directory search</h1>
      <p className="ims-muted">Some filters are invalid.</p><Link prefetch={false} href="/members" className="ims-text-link">Clear all filters</Link></section>;
  }

  const result = await searchDirectory(query).catch((error: unknown) => {
    if (error instanceof MemberDirectoryRateLimitError) return error;
    throw error;
  });
  if (result instanceof MemberDirectoryRateLimitError) {
    return <section className="ims-panel ims-panel-body"><h1 className="text-xl font-semibold">{result.unavailable ? "Directory temporarily unavailable" : "Too many directory requests"}</h1>
      <p className="ims-muted">{result.unavailable ? "Please try again shortly." : `Please try again in ${result.retryAfterSeconds} seconds.`}</p></section>;
  }

  const filtered = Object.keys(FILTER_LABELS).some((k) => query[k as keyof DirectoryQuery] !== undefined);
  const [cohorts, recent] = await Promise.all([listCohorts(), filtered || query.page > 1 ? Promise.resolve([]) : recentlyJoined(4)]);
  const cohortLabel = (id?: string) => cohorts.find((c) => c.id === id)?.label ?? id;
  const chatUnavailable = params.chat === "unavailable";

  // Keeps the mentorship filter bound to pagination links (existing behaviour).
  const nextParams = toParams(query, { page: String(query.page + 1) });
  if (result.mentorship) nextParams.set("mentorship", result.mentorship);
  const prevParams = toParams(query, { page: String(query.page - 1) });

  const activeFilters = (Object.keys(FILTER_LABELS) as (keyof DirectoryQuery)[]).filter((k) => query[k] !== undefined).map((k) => {
    const raw = query[k];
    const value = k === "cohort" ? cohortLabel(String(raw)) : k === "status" ? PROFESSIONAL_STATUS_LABELS[String(raw)]
      : k === "mentorship" ? MENTORSHIP_LABELS[String(raw)] : raw === true ? "Yes" : String(raw);
    return { key: k, label: `${FILTER_LABELS[k]}: ${value}`, href: `/members?${toParams(query, { [k]: undefined, page: undefined })}` };
  });

  return (
    <div className="ims-stack">
      <FlashNotice />
      {chatUnavailable && <p role="alert" className="ims-flash ims-flash-error">This conversation is unavailable. The member may no longer be active or may accept messages from connections only.</p>}
      <header className="ims-page-heading">
        <div>
          <h1>Alumni directory</h1>
          <p>Find IMS students and graduates by promotion, company, skills, location and availability.</p>
        </div>
        <Link prefetch={false} href="/network" className="ims-outline-button">My network</Link>
      </header>

      {recent.length > 0 && (
        <section className="ims-panel" aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="ims-panel-title">Recently joined</h2>
          <div className="ims-panel-body ims-card-grid">
            {recent.map((m) => (
              <Link key={m.userId} prefetch={false} href={`/members/${encodeURIComponent(m.userId)}`} className="ims-member-card-head">
                <MemberAvatar userId={m.userId} displayName={m.displayName} hasAvatar={m.hasAvatar} version={m.avatarVersion} size="sm" />
                <span className="ims-grow"><strong className="block ims-truncate">{m.displayName}</strong><span className="ims-small ims-muted block ims-truncate">{m.headline ?? "New member"}</span></span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="ims-filter-layout">
        <aside className="ims-panel ims-filter-panel" aria-label="Filters">
          <details className="ims-filter-details" open={activeFilters.length > 0}>
          <summary>Filters{activeFilters.length > 0 ? ` (${activeFilters.length})` : ""}</summary>
          <form action="/members" method="get" className="ims-panel-body">
            <label className="ims-field">Search<input name="q" maxLength={80} placeholder="Name, company, role, skill" defaultValue={query.q ?? ""} /></label>
            <label className="ims-field">Promotion<select name="cohort" defaultValue={query.cohort ?? ""}><option value="">Any promotion</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
            <div className="ims-form-grid ims-grid-2">
              <label className="ims-field">Graduated<input name="year" type="number" min={1950} max={2100} defaultValue={query.year ?? ""} /></label>
              <label className="ims-field">Enrolled<input name="enrollment" type="number" min={1950} max={2100} defaultValue={query.enrollment ?? ""} /></label>
            </div>
            <label className="ims-field">Company<input name="company" maxLength={80} defaultValue={query.company ?? ""} /></label>
            <label className="ims-field">Industry<input name="industry" maxLength={80} defaultValue={query.industry ?? ""} /></label>
            <label className="ims-field">Job title<input name="title" maxLength={80} defaultValue={query.title ?? ""} /></label>
            <label className="ims-field">Skills (comma separated, all must match)<input name="skills" maxLength={200} defaultValue={query.skills ?? ""} /></label>
            <div className="ims-form-grid ims-grid-2-1">
              <label className="ims-field">City<input name="location" maxLength={80} defaultValue={query.location ?? ""} /></label>
              <label className="ims-field">Country<input name="country" maxLength={2} placeholder="MA" defaultValue={query.country ?? ""} /></label>
            </div>
            <label className="ims-field">Professional status<select name="status" defaultValue={query.status ?? ""}><option value="">Any</option>{Object.entries(PROFESSIONAL_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label className="ims-field">Students or graduates<select name="academic" defaultValue={query.academic ?? ""}><option value="">Both</option><option value="STUDENT">Current students</option><option value="GRADUATE">Graduates</option></select></label>
            <label className="ims-field">Mentorship<select id="mentorship" name="mentorship" defaultValue={query.mentorship ?? ""}><option value="">Any availability</option><option value="open">Open to mentor</option><option value="seeking">Seeking a mentor</option><option value="unavailable">Unavailable</option></select></label>
            <label className="ims-field">Open to<select name="open" defaultValue={query.open ?? ""}><option value="">Any</option><option value="internship">Internships</option><option value="pfe">PFE</option><option value="employment">Employment</option><option value="collaboration">Collaboration</option></select></label>
            <label className="ims-field">Sort by<select name="sort" defaultValue={query.sort}><option value="name">Name</option><option value="recent">Recently joined</option><option value="graduation">Graduation year</option></select></label>
            <label className="ims-check"><input type="checkbox" name="verified" value="1" defaultChecked={query.verified} /> Verified members only</label>
            <label className="ims-check"><input type="checkbox" name="saved" value="1" defaultChecked={query.saved} /> My saved members</label>
            <div className="ims-actions ims-filter-actions"><button type="submit" className="ims-primary-button">Apply filters</button><Link prefetch={false} href="/members" className="ims-text-link">Clear all</Link></div>
          </form>
          </details>
        </aside>

        <section className="ims-stack" aria-label="Results">
          {activeFilters.length > 0 && (
            <div className="ims-chips" aria-label="Active filters">
              {activeFilters.map((f) => <Link key={f.key} prefetch={false} href={f.href} className="ims-chip ims-chip-strong" aria-label={`Remove filter ${f.label}`}>{f.label} <X size={12} aria-hidden="true" /></Link>)}
              <Link prefetch={false} href="/members" className="ims-text-link">Clear all</Link>
            </div>
          )}
          {result.members.length === 0 ? (
            <div className="ims-panel ims-empty">
              <p>No members match these filters.</p>
              <p>Try fewer filters, another spelling, or <Link prefetch={false} href="/members" className="ims-text-link">clear all filters</Link>.</p>
            </div>
          ) : (
            <div className="ims-card-grid">
              {result.members.map((m) => (
                <article key={m.userId} className="ims-member-card">
                  <Link prefetch={false} href={`/members/${encodeURIComponent(m.userId)}`} className="ims-member-card-head">
                    <MemberAvatar userId={m.userId} displayName={m.displayName} hasAvatar={m.hasAvatar} version={m.avatarVersion} size="sm" />
                    <span className="ims-grow">
                      <h3 className="ims-truncate">{m.displayName} {m.verified && <BadgeCheck size={14} aria-label="Verified member" className="inline text-[var(--ims-link)]" />}</h3>
                      <span className="ims-small ims-muted block">{m.headline ?? ([m.jobTitle, m.company].filter(Boolean).join(" · ") || "IMS member")}</span>
                    </span>
                  </Link>
                  <div className="ims-chips">
                    {m.cohortLabel && <span className="ims-chip ims-chip-strong">{m.cohortLabel}</span>}
                    {!m.cohortLabel && m.graduationYear && <span className="ims-chip">Class of {m.graduationYear}</span>}
                    {(m.location || m.countryCode) && <span className="ims-chip">{[m.location, m.countryCode].filter(Boolean).join(", ")}</span>}
                    {m.mentorship === "open" && <span className="ims-chip">Mentor</span>}
                    {m.openTo.map((o) => <span key={o} className="ims-chip">Open: {o}</span>)}
                  </div>
                  {m.skills.length > 0 && <p className="ims-small ims-muted ims-truncate">{m.skills.join(" · ")}</p>}
                  <ConnectionControls target={m.userId} state={m.connection} returnTo="directory" saved={m.connection === "SELF" ? undefined : m.saved} />
                </article>
              ))}
            </div>
          )}
          <nav className="ims-actions ims-row-center" aria-label="Pagination">
            {query.page > 1 && <Link prefetch={false} href={`/members?${prevParams}`} className="ims-outline-button">Previous</Link>}
            <span className="ims-small ims-muted">Page {query.page}</span>
            {result.hasMore && <Link prefetch={false} href={`/members?${nextParams.toString()}`} className="ims-outline-button">Next page</Link>}
          </nav>
        </section>
      </div>
    </div>
  );
}
