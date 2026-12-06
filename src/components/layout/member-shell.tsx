"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type KeyboardEvent } from "react";
import { Bell, Search, PanelLeft, X, ArrowRight, Ellipsis } from "lucide-react";
import { MemberAvatar } from "@/components/members/member-avatar";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { memberNavigation, type NavItem } from "./member-navigation";

const subscribe = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

/** Marks the link that was just pressed while its page loads, so one tap is clearly enough. */
function PendingHint() {
  const { pending } = useLinkStatus();
  return <span aria-hidden="true" className="ims-link-pending" data-pending={pending || undefined}/>;
}

function ThemeSelect({ id, className }: { id: string; className: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  return <select id={id} className={className} value={mounted ? theme ?? "dark" : "dark"} onChange={event => setTheme(event.target.value)}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>;
}

export function MemberShell({ children, name, year, canAdmin, canRecover, userId, hasAvatar, avatarVersion }: { children: ReactNode; name: string; year: number | null; canAdmin: boolean; canRecover: boolean; userId: string; hasAvatar: boolean; avatarVersion: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const nav = useMemo(() => memberNavigation({ canAdmin, canRecover }), [canAdmin, canRecover]);
  const term = query.trim();
  const matching = nav.all.filter(route => route.label.toLowerCase().includes(term.toLowerCase()));
  const current = nav.current(pathname);

  const openSearch = useCallback(() => { setQuery(""); if (!dialog.current?.open) dialog.current?.showModal(); search.current?.focus(); }, []);
  const closeMenu = useCallback((returnFocus = false) => { setMobile(false); if (returnFocus) moreButton.current?.focus(); }, []);
  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); openSearch(); }
      if (event.key === "Escape") closeMenu(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openSearch, closeMenu]);
  // Opening the phone "More" sheet moves focus into it.
  useEffect(() => { if (mobile) sidebar.current?.querySelector<HTMLAnchorElement>(".ims-nav-links a")?.focus(); }, [mobile]);
  function navigateResults(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.nativeEvent.isComposing) return;
    const links = Array.from(results.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? []);
    if (!links.length) return;
    event.preventDefault();
    const index = links.findIndex(link => link === document.activeElement);
    if (event.key === "ArrowDown") links[(index + 1) % links.length]?.focus();
    else if (index <= 0) search.current?.focus();
    else links[index - 1]?.focus();
  }
  function go(href: string) { dialog.current?.close(); setMobile(false); router.push(href); }
  const navLink = ({ href, label, icon: Icon }: NavItem) => <Link key={href} href={href} prefetch={false} aria-current={current?.href === href ? "page" : undefined} aria-label={label} title={label} onClick={() => setMobile(false)}><Icon size={19} aria-hidden="true"/><span className="ims-nav-label">{label}</span><PendingHint/></Link>;
  return <div className={`ims-workspace ${collapsed ? "ims-collapsed" : ""}`}>
    <a className="ims-skip" href="#member-content">Skip to content</a>
    {mobile && <button type="button" className="ims-nav-scrim" aria-label="Close menu" tabIndex={-1} onClick={() => closeMenu(true)}/>}
    <aside id="ims-sidebar" ref={sidebar} className={`ims-nav ${mobile ? "ims-nav-open" : ""}`}>
      <Link href="/dashboard" prefetch={false} className="ims-brand" title="IMS Network dashboard" onClick={() => setMobile(false)}><span className="ims-mark" aria-hidden="true"/><span className="ims-nav-label">IMS Network<small>ESITH alumni</small></span></Link>
      <nav aria-label="Member navigation" className="ims-nav-groups">
        <div className="ims-nav-links">{nav.main.map(navLink)}</div>
        <div className="ims-nav-links ims-nav-secondary" role="group" aria-labelledby="ims-nav-account-label"><p id="ims-nav-account-label" className="ims-nav-group-label ims-nav-label">Account</p>{nav.account.map(navLink)}</div>
      </nav>
      <div className="ims-nav-bottom">
        <div className="ims-nav-theme"><label htmlFor="ims-theme-menu">Appearance</label><ThemeSelect id="ims-theme-menu" className="ims-theme"/></div>
        <Link href="/profile" prefetch={false} className="ims-account" title="Edit profile" onClick={() => setMobile(false)}><MemberAvatar userId={userId} displayName={name} hasAvatar={hasAvatar} version={avatarVersion} size="sm"/><span className="ims-nav-label ims-account-copy"><strong>{name}</strong><small>{year ? `Class of ${year}` : "Member profile"}</small></span></Link><SignOutButton/>
      </div>
    </aside>
    <div className="ims-workspace-main">
      <header className="ims-topbar">
        <button type="button" className="ims-icon-button ims-desktop-toggle" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} aria-controls="ims-sidebar" onClick={() => setCollapsed(value => !value)}><PanelLeft size={19} aria-hidden="true"/></button>
        <button type="button" ref={searchTrigger} className="ims-search-trigger" onClick={openSearch} title="Search and quick navigation"><Search size={18} aria-hidden="true"/><span>Search alumni or navigate…</span><kbd>Ctrl / ⌘ K</kbd></button>
        <span className="ims-theme-top"><label className="sr-only" htmlFor="ims-theme">Appearance</label><ThemeSelect id="ims-theme" className="ims-theme"/></span>
        <Link className="ims-icon-button" href="/notifications" prefetch={false} aria-label="Notifications" title="Notifications"><Bell size={19} aria-hidden="true"/></Link>
        <Link className="ims-top-profile" href="/profile" prefetch={false} aria-label="My profile" title="My profile"><span aria-hidden="true"><MemberAvatar userId={userId} displayName={name} hasAvatar={hasAvatar} version={avatarVersion} size="sm"/></span></Link>
      </header>
      <main id="member-content" tabIndex={-1} className="ims-content">{children}</main>
    </div>
    {/* Phone navigation (iOS tab bar pattern); hidden on wider screens, where the sidebar is visible.
        "More" opens the sidebar as a sheet above the bar for every page without a tab. */}
    <nav aria-label="Primary" className="ims-tabbar">
      {nav.tabs.map(({ href, label, icon: Icon }) => {
        const active = current?.href === href;
        return <Link key={href} href={href} prefetch={false} aria-current={active ? "page" : undefined} onClick={() => setMobile(false)}><Icon size={22} aria-hidden="true"/><span>{label}</span><PendingHint/></Link>;
      })}
      <button type="button" ref={moreButton} aria-expanded={mobile} aria-controls="ims-sidebar" data-active={nav.isMorePage(pathname) || undefined} onClick={() => setMobile(value => !value)}><Ellipsis size={22} aria-hidden="true"/><span>More</span></button>
    </nav>
    <dialog ref={dialog} onKeyDown={navigateResults} onClose={() => searchTrigger.current?.focus()} className="ims-command" aria-labelledby="ims-command-title"><div className="ims-section-heading"><h2 id="ims-command-title">Quick navigation</h2><button type="button" className="ims-icon-button" aria-label="Close search" onClick={() => dialog.current?.close()}><X size={20} aria-hidden="true"/></button></div><form onSubmit={event => { event.preventDefault(); if (matching.length) go(matching[0].href); else if (term) go(`/members?q=${encodeURIComponent(term)}`); }}><label className="sr-only" htmlFor="ims-command-query">Find a page or alumni</label><input id="ims-command-query" ref={search} className="ims-command-input" placeholder="Find a page or alumni…" maxLength={80} value={query} onChange={event => setQuery(event.target.value)}/><button type="submit" className="sr-only">Open first result</button></form><nav ref={results} aria-label="Search results" className="ims-nav-links">{matching.map(({ href, label, icon: Icon }) => <Link key={href} href={href} prefetch={false} onClick={() => { dialog.current?.close(); setMobile(false); }}><Icon size={19} aria-hidden="true"/>{label}</Link>)}{term && <Link href={`/members?q=${encodeURIComponent(term)}`} prefetch={false} onClick={() => dialog.current?.close()}><Search size={19} aria-hidden="true"/><span className="min-w-0 truncate">Search directory for “{term}”</span><ArrowRight size={16} aria-hidden="true"/></Link>}</nav><p className="ims-command-hint">↑ ↓ or Tab to navigate · Enter to open · Esc to close</p></dialog>
  </div>;
}
