import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, Sprout, Users, X } from "lucide-react";

import { FilterAutoSubmit } from "@/components/members/filter-auto-submit";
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

const VISIBLE_SKILLS = 3;
/** "Open to internship, PFE": one line instead of one tag per item. */
const openToLabel = (items: string[]) => items.map((o) => (o === "PFE" ? o : o.toLowerCase())).join(", ");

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
  const [cohorts, recent] = await Promise.all([listCohorts(), // "Recently joined" only adds something when the results do not already show everyone.
    filtered || query.page > 1 || !result.hasMore ? Promise.resolve([]) : recentlyJoined(4)]);
  const cohortLabel = (id?: string) => cohorts.find((c) => c.id === id)?.label ?? id;
  const chatUnavailable = params.chat === "unavailable";

  // Keeps the mentorship filter bound to pagination links (existing behaviour).
  const nextParams = toParams(query, { page: String(query.page + 1) });
  if (result.mentorship) nextParams.set("mentorship", result.mentorship);
  const prevParams = toParams(query, { page: String(query.page - 1) });

  const ADVANCED: (keyof DirectoryQuery)[] = ["year", "enrollment", "company", "industry", "title", "skills", "location", "country", "status", "academic", "verified", "saved"];
  const advancedActive = ADVANCED.filter((k) => query[k] !== undefined).length;
  const resultSummary = result.members.length === 0 ? null
    : query.page === 1 && !result.hasMore ? `${result.members.length} ${result.members.length === 1 ? "member" : "members"}`
    : `Page ${query.page} · ${result.members.length} members`;

  const activeFilters = (Object.keys(FILTER_LABELS) as (keyof DirectoryQuery)[]).filter((k) => query[k] !== undefined).map((k) => {
    const raw = query[k];
    const value = k === "cohort" ? cohortLabel(String(raw)) : k === "status" ? PROFESSIONAL_STATUS_LABELS[String(raw)]
      : k === "mentorship" ? MENTORSHIP_LABELS[String(raw)] : raw === true ? "Yes" : String(raw);
    return { key: k, label: `${FILTER_LABELS[k]}: ${value}`, href: `/members?${toParams(query, { [k]: undefined, page: undefined })}` };
  });
  const choiceFilters = activeFilters.filter((f) => f.key !== "q").length;
  // Your own card comes first, marked "You", so it never reads as just another result.
  const members = [...result.members].sort((a, b) => Number(b.connection === "SELF") - Number(a.connection === "SELF"));

  return (
    <div className="ims-stack">
      <FlashNotice />
      {chatUnavailable && <p role="alert" className="ims-flash ims-flash-error">This conversation is unavailable. The member may no longer be active or may accept messages from connections only.</p>}
      <header className="ims-page-heading ims-dir-heading">
        <h1>Alumni directory</h1>
        <Link prefetch={false} href="/network" className="ims-outline-button ims-dir-network"><Users size={14} aria-hidden="true" /> My network</Link>
        <p>Find IMS students and graduates by promotion, company, skills, location and availability.</p>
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
          <form id="directory-filters" action="/members" method="get" role="search" aria-label="Search the directory">
          <div className="ims-panel-body ims-filter-search">
            <label className="ims-field">Search members<input name="q" type="search" enterKeyHint="search" maxLength={80} placeholder="Name, company, role, skill" defaultValue={query.q ?? ""} /></label>
          </div>
          <details className="ims-filter-details" open={choiceFilters > 0}>
          <summary>Filters{choiceFilters > 0 ? ` (${choiceFilters})` : ""}</summary>
          <div className="ims-panel-body">
            <label className="ims-field">Promotion<select name="cohort" defaultValue={query.cohort ?? ""}><option value="">Any promotion</option>{cohorts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
            <label className="ims-field">Mentorship<select id="mentorship" name="mentorship" defaultValue={query.mentorship ?? ""}><option value="">Any availability</option><option value="open">Open to mentor</option><option value="seeking">Seeking a mentor</option><option value="unavailable">Unavailable</option></select></label>
            <label className="ims-field">Open to<select name="open" defaultValue={query.open ?? ""}><option value="">Any</option><option value="internship">Internships</option><option value="pfe">PFE</option><option value="employment">Employment</option><option value="collaboration">Collaboration</option></select></label>
            <details className="ims-more-filters" open={advancedActive > 0}>
              <summary>More filters{advancedActive > 0 ? ` (${advancedActive})` : ""}</summary>
              <div className="ims-stack">
                <fieldset className="ims-form-grid ims-grid-2"><legend className="ims-field-legend">Year</legend>
                  <label className="ims-field">Graduated<input name="year" type="number" inputMode="numeric" min={1950} max={2100} placeholder="e.g. 2020" defaultValue={query.year ?? ""} /></label>
                  <label className="ims-field">Enrolled<input name="enrollment" type="number" inputMode="numeric" min={1950} max={2100} placeholder="e.g. 2016" defaultValue={query.enrollment ?? ""} /></label>
                </fieldset>
                <label className="ims-field">Company<input name="company" maxLength={80} placeholder="e.g. TexLab" defaultValue={query.company ?? ""} /></label>
                <label className="ims-field">Industry<input name="industry" maxLength={80} placeholder="e.g. Textile, IT" defaultValue={query.industry ?? ""} /></label>
                <label className="ims-field">Job title<input name="title" maxLength={80} placeholder="e.g. Engineer" defaultValue={query.title ?? ""} /></label>
                <label className="ims-field">Skills (comma separated, all must match)<input name="skills" maxLength={200} placeholder="e.g. Lean, Python" defaultValue={query.skills ?? ""} /></label>
                <div className="ims-form-grid ims-grid-2-1">
                  <label className="ims-field">City<input name="location" maxLength={80} placeholder="Any city" defaultValue={query.location ?? ""} /></label>
                  <label className="ims-field">Country<input name="country" maxLength={2} placeholder="Any" autoCapitalize="characters" defaultValue={query.country ?? ""} /></label>
                </div>
                <label className="ims-field">Professional status<select name="status" defaultValue={query.status ?? ""}><option value="">Any</option>{Object.entries(PROFESSIONAL_STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <label className="ims-field">Students or graduates<select name="academic" defaultValue={query.academic ?? ""}><option value="">Both</option><option value="STUDENT">Current students</option><option value="GRADUATE">Graduates</option></select></label>
                <label className="ims-check"><input type="checkbox" name="verified" value="1" defaultChecked={query.verified} /> Verified members only</label>
                <label className="ims-check"><input type="checkbox" name="saved" value="1" defaultChecked={query.saved} /> My saved members</label>
              </div>
            </details>
            <label className="ims-field">Sort by<select name="sort" defaultValue={query.sort}><option value="name">Name</option><option value="recent">Recently joined</option><option value="graduation">Graduation year</option></select></label>
            <div className="ims-actions ims-filter-actions"><button type="submit" className="ims-primary-button">Apply</button><Link prefetch={false} href="/members" className="ims-text-link">Clear all</Link></div>
            <p className="ims-filter-hint">Choices apply right away. Press Enter or Apply after typing.</p>
          </div>
          </details>
          </form>
          <FilterAutoSubmit formId="directory-filters" />
        </aside>

        <section className="ims-stack" aria-label="Results">
          {resultSummary && <p className="ims-result-summary" role="status">{resultSummary}</p>}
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
              {members.map((m) => {
                const self = m.connection === "SELF";
                const meta = [m.cohortLabel ?? (m.graduationYear ? `Class of ${m.graduationYear}` : null), [m.location, m.countryCode].filter(Boolean).join(", ") || null].filter(Boolean).join(" · ");
                const moreSkills = m.skills.slice(VISIBLE_SKILLS);
                return (
                <article key={m.userId} className="ims-member-card" data-self={self || undefined}>
                  <Link prefetch={false} href={`/members/${encodeURIComponent(m.userId)}`} className="ims-member-card-head">
                    <MemberAvatar userId={m.userId} displayName={m.displayName} hasAvatar={m.hasAvatar} version={m.avatarVersion} size="sm" />
                    <span className="ims-grow">
                      <h3 className="ims-card-name"><span className="ims-truncate">{m.displayName}</span>
                        {m.verified && <span className="ims-verified" title="Verified IMS member"><BadgeCheck size={15} aria-hidden="true" /><span className="sr-only">Verified IMS member</span></span>}
                        {self && <span className="ims-you">You</span>}</h3>
                      <span className="ims-card-headline">{m.headline ?? ([m.jobTitle, m.company].filter(Boolean).join(" · ") || "IMS member")}</span>
                    </span>
                  </Link>
                  {meta && <p className="ims-card-meta">{meta}</p>}
                  {(m.mentorship === "open" || m.openTo.length > 0) && (
                    <p className="ims-card-tags">
                      {m.mentorship === "open" && <span className="ims-tag ims-tag-mentor"><Sprout size={12} aria-hidden="true" /> Mentor</span>}
                      {m.openTo.length > 0 && <span className="ims-tag">Open to {openToLabel(m.openTo)}</span>}
                    </p>
                  )}
                  {m.skills.length > 0 && (
                    <p className="ims-card-skills"><span className="sr-only">Skills: </span>{m.skills.slice(0, VISIBLE_SKILLS).join(" · ")}
                      {moreSkills.length > 0 && <span className="ims-skill-more" title={moreSkills.join(", ")}>+{moreSkills.length}<span className="sr-only"> more: {moreSkills.join(", ")}</span></span>}</p>
                  )}
                  <ConnectionControls target={m.userId} state={m.connection} returnTo="directory" saved={self ? undefined : m.saved} compact />
                </article>
                );
              })}
            </div>
          )}
          {(query.page > 1 || result.hasMore) && <nav className="ims-actions ims-row-center" aria-label="Pagination">
            {query.page > 1 && <Link prefetch={false} href={`/members?${prevParams}`} className="ims-outline-button">Previous</Link>}
            <span className="ims-small ims-muted">Page {query.page}</span>
            {result.hasMore && <Link prefetch={false} href={`/members?${nextParams.toString()}`} className="ims-outline-button">Next page</Link>}
          </nav>}
        </section>
      </div>
    </div>
  );
}
