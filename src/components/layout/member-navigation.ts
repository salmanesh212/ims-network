import { Bell, Flag, Handshake, KeyRound, LayoutDashboard, MessageCircle, Settings, ShieldCheck, Smartphone, UserRound, Users, UsersRound, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };
export type MemberNavigation = {
  /** Everyday pages: the top group of the sidebar. */
  main: NavItem[];
  /** Settings and safety pages: the second, quieter sidebar group. */
  account: NavItem[];
  /** The phone tab bar; anything else is reached through its "More" sheet. */
  tabs: NavItem[];
  /** Every page, for the command palette. */
  all: NavItem[];
  /** The page `pathname` belongs to (longest matching prefix), if any. */
  current(pathname: string): NavItem | undefined;
  /** True when `pathname` belongs to a page that has no tab of its own. */
  isMorePage(pathname: string): boolean;
};

const HOME = { href: "/dashboard", label: "Overview", icon: LayoutDashboard };
const DIRECTORY = { href: "/members", label: "Directory", icon: UsersRound };
const COMMUNITIES = { href: "/communities", label: "Communities", icon: Users };
const MESSAGES = { href: "/messages", label: "Messages", icon: MessageCircle };

/** Single source of truth for member navigation: sidebar, command palette and phone tab bar. */
export function memberNavigation({ canAdmin, canRecover }: { canAdmin: boolean; canRecover: boolean }): MemberNavigation {
  const main: NavItem[] = [
    HOME,
    DIRECTORY,
    { href: "/network", label: "My network", icon: Handshake },
    COMMUNITIES,
    MESSAGES,
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/profile", label: "My profile", icon: UserRound },
  ];
  const account: NavItem[] = [
    ...(canAdmin ? [{ href: "/admin", label: "Administration", icon: ShieldCheck }] : []),
    { href: "/moderation", label: "Safety & reports", icon: Flag },
    { href: "/account-privacy", label: "Privacy & security", icon: Settings },
    { href: "/install", label: "Install app", icon: Smartphone },
    ...(canRecover ? [{ href: "/account-recovery", label: "Recovery code", icon: KeyRound }] : []),
  ];
  const tabs: NavItem[] = [{ ...HOME, label: "Home" }, DIRECTORY, { ...COMMUNITIES, label: "Groups" }, MESSAGES];
  const all = [...main, ...account];

  function current(pathname: string) {
    return all
      .filter((item) => pathname === item.href || pathname.startsWith(item.href + "/"))
      .sort((a, b) => b.href.length - a.href.length)[0];
  }
  function isMorePage(pathname: string) {
    const page = current(pathname);
    return page !== undefined && !tabs.some((tab) => tab.href === page.href);
  }
  return { main, account, tabs, all, current, isMorePage };
}
