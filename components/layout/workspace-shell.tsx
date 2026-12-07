import {
  BriefcaseBusiness,
  ClipboardList,
  ClipboardCheck,
  ChevronDown,
  Home,
  Inbox,
  Banknote,
  LayoutDashboard,
  ShieldCheck,
  UserRoundCog,
  SlidersHorizontal,
  FileBarChart2,
  Globe2,
  Layers3,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";

type WorkspaceSection = "dashboard" | "projects" | "inbox" | "reviews" | "access" | "settings" | "delivery" | "finance" | "reports" | "operations" | "public";

const navigation: { name: string; href: string; section: WorkspaceSection; icon: LucideIcon }[] = [
  { name: "Home", href: "/dashboard", section: "dashboard", icon: LayoutDashboard },
  { name: "Inbox", href: "/inbox", section: "inbox", icon: Inbox },
  { name: "Projects", href: "/projects", section: "projects", icon: BriefcaseBusiness },
  { name: "Delivery", href: "/delivery", section: "delivery", icon: ClipboardList },
  { name: "Finance", href: "/finance", section: "finance", icon: Banknote },
  { name: "Reports", href: "/reports", section: "reports", icon: FileBarChart2 },
  { name: "Public dashboard", href: "/public", section: "public", icon: Globe2 },
  { name: "Operations", href: "/operations", section: "operations", icon: Layers3 },
  { name: "Reviews", href: "/reviews", section: "reviews", icon: ClipboardCheck },
  { name: "Access", href: "/access", section: "access", icon: UserRoundCog },
  { name: "Settings", href: "/settings", section: "settings", icon: SlidersHorizontal },
];

export function WorkspaceShell({
  children,
  active,
  email,
  roleNames,
  municipalityName,
}: {
  children: React.ReactNode;
  active: WorkspaceSection;
  email: string;
  roleNames: string[];
  municipalityName: string;
}) {
  const initials = email.split("@")[0]?.slice(0, 2).toUpperCase() || "MU";

  return (
    <div className="workspace-dark min-h-screen bg-[#101010] text-slate-200 lg:flex">
      <aside className="hidden w-[68px] shrink-0 flex-col items-center border-r border-white/[0.07] bg-[#0c0c0d] py-3 lg:flex">
        <Link
          href="/dashboard"
          aria-label="Municipal Projects home"
          title="Municipal Projects"
          className="mb-5 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-[#07130e] shadow-lg shadow-emerald-950/30"
        >
          <ShieldCheck size={22} aria-hidden="true" />
        </Link>
        <nav aria-label="Primary navigation" className="flex w-full flex-col items-center gap-2">
          {navigation.map(({ name, href, section, icon: Icon }) => {
            const isActive = active === section;
            return (
              <Link
                key={section}
                href={href}
                aria-current={isActive ? "page" : undefined}
                title={name}
                className={`relative flex h-11 w-11 items-center justify-center rounded-xl transition ${
                  isActive
                    ? "bg-[#252527] text-white shadow-inner shadow-white/[0.03] before:absolute before:-left-[9px] before:h-6 before:w-[3px] before:rounded-r before:bg-emerald-400"
                    : "text-slate-500 hover:bg-white/[0.06] hover:text-slate-200"
                }`}
              >
                <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                <span className="sr-only">{name}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col items-center gap-3">
          <span title={email} className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#29292b] text-xs font-semibold text-white">
            {initials}
          </span>
        </div>
      </aside>

      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-white/[0.07] bg-[#181819] lg:flex">
        <Link href="/dashboard" className="flex h-[61px] items-center gap-3 border-b border-white/[0.07] px-4 transition hover:bg-white/[0.025]">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
            <ShieldCheck size={19} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-slate-100">{municipalityName}</span>
            <span className="mt-0.5 block text-[11px] text-slate-500">Projects workspace</span>
          </span>
          <ChevronDown size={16} className="text-slate-500" aria-hidden="true" />
        </Link>

        <div className="flex items-center justify-between px-4 pb-2 pt-5">
          <h2 className="text-[15px] font-semibold tracking-tight text-white">{active === "projects" ? "Projects" : active === "delivery" ? "Delivery" : active === "finance" ? "Finance" : active === "reports" ? "Reports" : active === "operations" ? "Operations" : active === "reviews" ? "Reviews" : active === "access" ? "Access" : active === "settings" ? "Settings" : "Home"}</h2>
          <span className="rounded-md border border-white/[0.09] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">PMIS</span>
        </div>
        <nav aria-label="Workspace navigation" className="space-y-1 px-2.5 pt-2">
          <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-600">Overview</p>
          {navigation.map(({ name, href, section, icon: Icon }) => {
            const isActive = active === section;
            return (
              <Link
                key={section}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-[13px] transition ${
                  isActive
                    ? "bg-[#29292b] font-medium text-white shadow-sm"
                    : "text-slate-400 hover:bg-white/[0.045] hover:text-slate-100"
                }`}
              >
                <Icon size={17} strokeWidth={1.8} className={isActive ? "text-emerald-300" : "text-slate-500"} aria-hidden="true" />
                {name}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-white/[0.07] p-3">
          <div className="mb-3 flex items-center gap-2.5 px-1.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#303033] text-[10px] font-semibold text-slate-200">{initials}</span>
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-slate-200">{email}</span>
              <span className="mt-0.5 block truncate text-[10px] capitalize text-slate-500">{roleNames.join(", ")}</span>
            </span>
          </div>
          <SignOutButton />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex h-[61px] items-center justify-between border-b border-white/[0.07] bg-[#111112] px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/dashboard" className="flex items-center gap-2 text-sm font-medium text-slate-400 lg:hidden">
              <ShieldCheck size={18} className="text-emerald-400" aria-hidden="true" />
              <span className="max-w-[34vw] truncate">{municipalityName}</span>
            </Link>
            <nav aria-label="Mobile navigation" className="flex max-w-[62vw] items-center gap-0.5 overflow-x-auto lg:hidden">
              {navigation.map(({ name, href, section, icon: Icon }) => (
                <Link key={section} href={href} aria-current={active === section ? "page" : undefined} aria-label={name} title={name} className={`rounded-lg p-2 transition ${active === section ? "bg-white/[0.08] text-emerald-300" : "text-slate-500 hover:bg-white/[0.05] hover:text-white"}`}>
                  <Icon size={17} aria-hidden="true" />
                </Link>
              ))}
            </nav>
            <span className="hidden text-xs text-slate-600 lg:block">{municipalityName}</span>
            <span className="hidden text-slate-700 lg:block">/</span>
            <span className="hidden items-center gap-2 text-sm font-medium text-slate-200 lg:flex">
              {active === "dashboard" ? <Home size={15} className="text-slate-500" aria-hidden="true" /> : active === "inbox" ? <Inbox size={15} className="text-slate-500" aria-hidden="true" /> : active === "reviews" ? <ClipboardCheck size={15} className="text-slate-500" aria-hidden="true" /> : active === "access" ? <UserRoundCog size={15} className="text-slate-500" aria-hidden="true" /> : active === "settings" ? <SlidersHorizontal size={15} className="text-slate-500" aria-hidden="true" /> : active === "delivery" ? <ClipboardList size={15} className="text-slate-500" aria-hidden="true" /> : active === "finance" ? <Banknote size={15} className="text-slate-500" aria-hidden="true" /> : active === "reports" ? <FileBarChart2 size={15} className="text-slate-500" aria-hidden="true" /> : active === "operations" ? <Layers3 size={15} className="text-slate-500" aria-hidden="true" /> : <BriefcaseBusiness size={15} className="text-slate-500" aria-hidden="true" />}
              {active === "dashboard" ? "Home" : active === "inbox" ? "Inbox" : active === "reviews" ? "Reviews" : active === "access" ? "Access" : active === "settings" ? "Settings" : active === "delivery" ? "Delivery" : active === "finance" ? "Finance" : active === "reports" ? "Reports" : active === "operations" ? "Operations" : "Projects"}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-48 truncate text-xs text-slate-500 sm:block">{email}</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-[#28282a] text-[11px] font-semibold text-slate-100 lg:hidden">{initials}</span>
            <div className="lg:hidden"><SignOutButton compact /></div>
          </div>
        </header>
        <div className="min-h-[calc(100vh-61px)]">{children}</div>
      </div>
    </div>
  );
}
