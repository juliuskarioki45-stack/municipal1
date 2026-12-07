"use client";

import {
  Archive,
  ArchiveRestore,
  Bell,
  Check,
  CheckCheck,
  Clock3,
  Filter,
  Inbox as InboxIcon,
  LoaderCircle,
  Mail,
  MailOpen,
  Search,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

type InboxTab = "Primary" | "Other" | "Later" | "Cleared";
type ReadFilter = "All" | "Unread" | "Read";
type NotificationRow = {
  id: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  category: "Primary" | "Other";
  snoozed_until: string | null;
  cleared_at: string | null;
  created_at: string;
};

const tabs: { name: InboxTab; icon: typeof InboxIcon }[] = [
  { name: "Primary", icon: InboxIcon },
  { name: "Other", icon: Bell },
  { name: "Later", icon: Clock3 },
  { name: "Cleared", icon: CheckCheck },
];

function isLater(item: NotificationRow) {
  return !item.cleared_at && Boolean(item.snoozed_until) && new Date(item.snoozed_until!).getTime() > Date.now();
}

function inTab(item: NotificationRow, tab: InboxTab) {
  if (tab === "Cleared") return Boolean(item.cleared_at);
  if (item.cleared_at) return false;
  if (tab === "Later") return isLater(item);
  if (isLater(item)) return false;
  return item.category === tab;
}

function formatTime(value: string) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat("en-KE", { day: "numeric", month: "short" }).format(new Date(value));
}

export function InboxWorkspace({ userId }: { userId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [activeTab, setActiveTab] = useState<InboxTab>("Primary");
  const [readFilter, setReadFilter] = useState<ReadFilter>("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [showNotice, setShowNotice] = useState(true);
  const [snoozeMenuId, setSnoozeMenuId] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data, error: queryError } = await supabase
      .from("notifications")
      .select("id,title,message,link,read,category,snoozed_until,cleared_at,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1000);

    if (queryError) {
      setError(queryError.message);
      setItems([]);
    } else {
      setItems((data ?? []) as NotificationRow[]);
    }
    setLoading(false);
  }, [supabase, userId]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    const channel = supabase
      .channel(`inbox:${userId}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      }, () => { void loadInbox(); })
      .subscribe();

    return () => { void supabase.removeChannel(channel); };
  }, [loadInbox, supabase, userId]);

  const otherUnreadCount = useMemo(
    () => items.filter((item) => !item.read && inTab(item, "Other")).length,
    [items],
  );

  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      if (!inTab(item, activeTab)) return false;
      if (readFilter === "Unread" && item.read) return false;
      if (readFilter === "Read" && !item.read) return false;
      return !query || `${item.title} ${item.message}`.toLocaleLowerCase().includes(query);
    });
  }, [activeTab, items, readFilter, search]);

  async function updateNotification(id: string, patch: Partial<NotificationRow>, successMessage?: string) {
    setBusy(id);
    const { data, error: updateError } = await supabase
      .from("notifications")
      .update(patch)
      .eq("id", id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();
    setBusy(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    if (!data) {
      toast.error("This notification could not be updated. Refresh and try again.");
      return;
    }
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
    if (successMessage) toast.success(successMessage);
  }

  async function clearVisible() {
    const ids = visibleItems.map((item) => item.id);
    if (!ids.length) return;
    setBusy("clear-all");
    const clearedAt = new Date().toISOString();
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ cleared_at: clearedAt })
      .in("id", ids)
      .eq("user_id", userId);
    setBusy(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    setItems((current) => current.map((item) => ids.includes(item.id) ? { ...item, cleared_at: clearedAt } : item));
    toast.success(`${ids.length} notification${ids.length === 1 ? "" : "s"} cleared`);
  }

  async function markVisibleRead() {
    const ids = visibleItems.filter((item) => !item.read).map((item) => item.id);
    if (!ids.length) return;
    setBusy("mark-all");
    const { error: updateError } = await supabase
      .from("notifications")
      .update({ read: true })
      .in("id", ids)
      .eq("user_id", userId);
    setBusy(null);
    if (updateError) {
      toast.error(updateError.message);
      return;
    }
    setItems((current) => current.map((item) => ids.includes(item.id) ? { ...item, read: true } : item));
    toast.success("Inbox marked as read");
  }

  function snoozeUntil(option: "hour" | "tomorrow" | "week") {
    const time = new Date();
    if (option === "hour") time.setHours(time.getHours() + 1);
    if (option === "tomorrow") {
      time.setDate(time.getDate() + 1);
      time.setHours(8, 0, 0, 0);
    }
    if (option === "week") {
      time.setDate(time.getDate() + 7);
      time.setHours(8, 0, 0, 0);
    }
    return time.toISOString();
  }

  return (
    <main className="inbox-page min-h-[calc(100vh-61px)] bg-[#101010]">
      <div className="flex h-14 items-center justify-between border-b border-white/[0.07] px-5 sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="truncate text-[19px] font-semibold tracking-tight text-slate-100">Inbox</h1>
          <button type="button" onClick={() => { setSearch(""); setReadFilter("All"); }} title="Clear inbox filters" aria-label="Clear inbox filters" className="hidden rounded-md p-1.5 text-slate-500 hover:bg-white/[0.06] hover:text-white sm:inline-flex">
            <Filter size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="relative hidden w-full max-w-[350px] sm:block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search inbox"
            aria-label="Search inbox"
            className="w-full rounded-lg border border-white/[0.08] bg-[#202022] py-2 pl-9 pr-3 text-xs text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-slate-500"
          />
        </div>
      </div>

      {showNotice && <div className="inbox-notice relative flex min-h-[54px] items-center justify-center gap-3 border-b border-white/[0.08] px-12 py-2 text-center text-xs text-slate-200 sm:text-sm">
        <span className="font-semibold text-emerald-300">PROJECT UPDATES</span>
        <span className="hidden text-slate-500 sm:inline">·</span>
        <span>Approvals, deadlines, and delivery updates in one place.</span>
        <button type="button" onClick={() => setShowNotice(false)} aria-label="Dismiss inbox notice" className="absolute right-4 rounded-md p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"><X size={17} /></button>
      </div>}

      <div className="flex h-[76px] items-stretch border-b border-white/[0.09] px-1 sm:px-3">
        {tabs.map(({ name, icon: Icon }) => (
          <button
            key={name}
            type="button"
            onClick={() => setActiveTab(name)}
            aria-current={activeTab === name ? "page" : undefined}
            className={`relative flex min-w-0 flex-1 items-center justify-center gap-2 border-b-2 px-2 text-sm transition sm:justify-start sm:px-5 ${
              activeTab === name
                ? "border-emerald-400 text-white"
                : "border-transparent text-slate-500 hover:text-slate-200"
            }`}
          >
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span className="font-medium">{name}</span>
            {name === "Other" && otherUnreadCount > 0 && <span className="text-[11px] text-slate-600">{otherUnreadCount} unread</span>}
          </button>
        ))}
      </div>

      <div className="flex min-h-[58px] items-center justify-between gap-3 border-b border-white/[0.06] px-5 sm:px-7">
        <div className="flex min-w-0 items-center gap-2">
          <label className="inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#19191a] px-3 py-1.5 text-xs text-slate-300">
            <Filter size={13} aria-hidden="true" />
            <span className="sr-only">Filter by read status</span>
            <select value={readFilter} onChange={(event) => setReadFilter(event.target.value as ReadFilter)} className="border-0 bg-transparent p-0 pr-1 text-xs text-slate-300 outline-none">
              <option value="All">Filter</option>
              <option value="Unread">Unread</option>
              <option value="Read">Read</option>
            </select>
          </label>
          <div className="relative sm:hidden">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" aria-label="Search inbox" className="w-32 rounded-full border border-white/[0.08] bg-[#202022] py-1.5 pl-8 pr-2 text-xs text-slate-200 outline-none focus:border-slate-500" />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => void markVisibleRead()} disabled={busy !== null || !visibleItems.some((item) => !item.read)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-200 disabled:cursor-not-allowed disabled:opacity-40">
            <Check size={14} aria-hidden="true" /><span className="hidden sm:inline">Mark read</span>
          </button>
          <button type="button" onClick={() => void clearVisible()} disabled={busy !== null || visibleItems.length === 0 || activeTab === "Cleared"} className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] px-2.5 py-2 text-xs text-slate-400 transition hover:border-white/20 hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 sm:px-3">
            {busy === "clear-all" ? <LoaderCircle size={14} className="animate-spin" /> : <CheckCheck size={14} aria-hidden="true" />}
            <span>Clear all</span>
          </button>
        </div>
      </div>

      <section aria-label={`${activeTab} notifications`} aria-live="polite" className="inbox-results min-h-[370px]">
        {loading ? (
          <div className="flex min-h-[360px] items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={17} className="animate-spin" />Loading your inbox</div>
        ) : error ? (
          <div className="mx-auto my-12 max-w-lg rounded-xl border border-rose-900/50 bg-rose-950/20 p-5 text-sm text-rose-200">
            <p className="font-medium">Inbox could not be loaded</p><p className="mt-1 text-rose-200/70">{error}</p>
            <button type="button" onClick={() => void loadInbox()} className="mt-3 rounded-md border border-rose-800/60 px-3 py-1.5 text-xs hover:bg-rose-900/30">Try again</button>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="flex min-h-[370px] flex-col items-center justify-center px-6 py-12 text-center">
            <div className="relative mb-5 flex h-[82px] w-[110px] items-center justify-center rounded-2xl bg-gradient-to-b from-indigo-500/25 to-indigo-900/50 text-indigo-300 shadow-[0_14px_50px_-20px_rgba(99,102,241,0.6)]">
              {activeTab === "Cleared" ? <CheckCheck size={39} strokeWidth={1.5} /> : <InboxIcon size={42} strokeWidth={1.5} />}
              <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border-4 border-[#101010] bg-indigo-500 text-white"><Sparkles size={12} /></span>
            </div>
            <h2 className="text-[22px] font-semibold tracking-tight text-slate-100">
              {search || readFilter !== "All" ? "No notifications found" : activeTab === "Cleared" ? "All caught up" : activeTab === "Later" ? "Nothing for later" : "Inbox zero"}
            </h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">
              {search || readFilter !== "All"
                ? "Try changing your search or filter."
                : activeTab === "Cleared"
                  ? "Notifications you clear will be kept here for reference."
                  : activeTab === "Later"
                    ? "Snoozed project updates will appear here when you need them."
                    : "Project approvals and important updates for your role will appear here."}
            </p>
            {(search || readFilter !== "All") && <button type="button" onClick={() => { setSearch(""); setReadFilter("All"); }} className="mt-4 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[0.05]">Clear filters</button>}
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {visibleItems.map((item) => (
              <li key={item.id} className={`group flex min-h-[83px] items-start gap-3 px-5 py-4 transition hover:bg-white/[0.025] sm:items-center sm:px-7 ${item.read ? "" : "bg-[#141416]"}`}>
                <span className="mt-2 flex w-3 shrink-0 justify-center sm:mt-0">
                  {!item.read && <span className="h-2 w-2 rounded-full bg-indigo-400" />}
                </span>
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/[0.07] bg-[#222225] text-slate-400">
                  {item.read ? <MailOpen size={16} /> : <Mail size={16} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {item.link && item.link.startsWith("/") && !item.link.startsWith("//") ? (
                      <Link href={item.link} onClick={() => { if (!item.read) void updateNotification(item.id, { read: true }); }} className={`truncate text-sm hover:text-emerald-300 ${item.read ? "font-medium text-slate-300" : "font-semibold text-white"}`}>{item.title}</Link>
                    ) : <p className={`truncate text-sm ${item.read ? "font-medium text-slate-300" : "font-semibold text-white"}`}>{item.title}</p>}
                    <span className="text-[11px] text-slate-600">{formatTime(item.created_at)}</span>
                    {item.category === "Other" && <span className="rounded bg-slate-700/50 px-1.5 py-0.5 text-[10px] text-slate-400">Other</span>}
                    {item.snoozed_until && isLater(item) && <span className="rounded bg-amber-950/50 px-1.5 py-0.5 text-[10px] text-amber-300">Later</span>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{item.message}</p>
                </div>
                <div className="relative flex shrink-0 items-center gap-0.5 self-center opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  {busy === item.id ? <LoaderCircle size={15} className="mx-2 animate-spin text-slate-500" /> : <>
                    <button type="button" onClick={() => void updateNotification(item.id, { read: !item.read })} title={item.read ? "Mark unread" : "Mark read"} aria-label={item.read ? "Mark unread" : "Mark read"} className="rounded-md p-2 text-slate-500 hover:bg-white/[0.07] hover:text-slate-100">{item.read ? <Mail size={15} /> : <MailOpen size={15} />}</button>
                    {activeTab === "Cleared" ? <button type="button" onClick={() => void updateNotification(item.id, { cleared_at: null }, "Notification restored")} title="Restore" aria-label="Restore notification" className="rounded-md p-2 text-slate-500 hover:bg-white/[0.07] hover:text-slate-100"><ArchiveRestore size={15} /></button> : <>
                      {activeTab === "Later" ? <button type="button" onClick={() => void updateNotification(item.id, { snoozed_until: null }, "Moved back to inbox")} title="Move back to inbox" aria-label="Move back to inbox" className="rounded-md p-2 text-slate-500 hover:bg-white/[0.07] hover:text-slate-100"><InboxIcon size={15} /></button> : <>
                        <button type="button" onClick={() => setSnoozeMenuId((current) => current === item.id ? null : item.id)} aria-expanded={snoozeMenuId === item.id} title="Move to Later" aria-label="Move to Later" className="rounded-md p-2 text-slate-500 hover:bg-white/[0.07] hover:text-slate-100"><Clock3 size={15} /></button>
                        {snoozeMenuId === item.id && <div className="absolute right-8 top-8 z-30 w-44 rounded-lg border border-white/10 bg-[#242426] p-1.5 shadow-xl">
                          {([ ["hour", "In one hour"], ["tomorrow", "Tomorrow morning"], ["week", "Next week"] ] as const).map(([option, label]) => <button key={option} type="button" onClick={() => { setSnoozeMenuId(null); void updateNotification(item.id, { snoozed_until: snoozeUntil(option) }, `Moved to Later: ${label.toLowerCase()}`); }} className="block w-full rounded-md px-2.5 py-2 text-left text-xs text-slate-300 hover:bg-white/[0.07]">{label}</button>)}
                        </div>}
                      </>}
                      <button type="button" onClick={() => void updateNotification(item.id, { category: item.category === "Primary" ? "Other" : "Primary" }, `Moved to ${item.category === "Primary" ? "Other" : "Primary"}`)} title={`Move to ${item.category === "Primary" ? "Other" : "Primary"}`} aria-label={`Move to ${item.category === "Primary" ? "Other" : "Primary"}`} className="rounded-md p-2 text-slate-500 hover:bg-white/[0.07] hover:text-slate-100"><Tag size={15} /></button>
                      <button type="button" onClick={() => void updateNotification(item.id, { cleared_at: new Date().toISOString() }, "Notification cleared")} title="Clear notification" aria-label="Clear notification" className="rounded-md p-2 text-slate-500 hover:bg-white/[0.07] hover:text-slate-100"><Archive size={15} /></button>
                    </>}
                  </>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="inbox-tip mx-5 flex min-h-[94px] items-center justify-center border-t border-white/[0.06] px-4 py-5 text-center sm:mx-0 sm:min-h-[130px]">
        <div>
          <span className="mb-3 inline-flex -translate-y-1/2 items-center gap-1.5 rounded-full border border-white/[0.09] bg-[#19191a] px-3 py-1 text-[11px] text-slate-500"><Sparkles size={12} />Project tip</span>
          <p className="-mt-2 text-base font-semibold text-slate-200 sm:text-lg">Keep approvals moving</p>
          <p className="mt-1 text-xs text-slate-500">Use Later for updates you want to return to, and Clear to keep your inbox focused.</p>
        </div>
      </footer>
    </main>
  );
}
