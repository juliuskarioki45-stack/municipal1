"use client";

import { useMemo, useState } from "react";
import { ShieldPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { InviteUserForm } from "@/components/admin/invite-user-form";

type UserOption = { id: string; full_name: string; email: string };
type PermissionOption = { id: string; name: string; description: string | null };
type Scope = "Global" | "Department" | "Project";
type Grant = { id: string; user_id: string; permission_id: string; scope_department_id: string | null; scope_project_id: string | null; expires_at: string | null; created_at: string };

export function PermissionGrantsWorkspace({ users, permissions, departments, projects, initialGrants, roles, inviteConfigured }: {
  users: UserOption[];
  permissions: PermissionOption[];
  departments: { id: string; name: string }[];
  projects: { id: string; name: string; project_reference: string }[];
  initialGrants: Grant[];
  roles: { name: string; description: string | null }[];
  inviteConfigured: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [userOptions, setUserOptions] = useState(users);
  const [grants, setGrants] = useState(initialGrants);
  const [userId, setUserId] = useState(users[0]?.id ?? "");
  const [permissionId, setPermissionId] = useState(permissions[0]?.id ?? "");
  const [scope, setScope] = useState<Scope>("Global");
  const [scopeId, setScopeId] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [saving, setSaving] = useState(false);
  const userMap = useMemo(() => new Map(userOptions.map((item) => [item.id, item])), [userOptions]);
  const permissionMap = useMemo(() => new Map(permissions.map((item) => [item.id, item])), [permissions]);
  const scopeLabel = (grant: Grant) => grant.scope_department_id
    ? `Department: ${departments.find((item) => item.id === grant.scope_department_id)?.name ?? "Unknown"}`
    : grant.scope_project_id
      ? `Project: ${projects.find((item) => item.id === grant.scope_project_id)?.project_reference ?? "Assigned"}`
      : "All projects";

  async function addGrant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !permissionId || (scope !== "Global" && !scopeId)) { toast.error("Select a user, permission, and scope."); return; }
    setSaving(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { toast.error("Your session has expired. Sign in again."); setSaving(false); return; }
    const insert = {
      user_id: userId,
      permission_id: permissionId,
      scope_department_id: scope === "Department" ? scopeId : null,
      scope_project_id: scope === "Project" ? scopeId : null,
      granted_by: user.id,
      expires_at: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null,
    };
    const { data, error } = await supabase.from("user_permission_grants").insert(insert).select("id,user_id,permission_id,scope_department_id,scope_project_id,expires_at,created_at").single();
    if (error) toast.error(error.message);
    else { setGrants((current) => [data as Grant, ...current]); toast.success("Permission grant added"); setScopeId(""); setExpiresAt(""); }
    setSaving(false);
  }

  async function removeGrant(grant: Grant) {
    const { error } = await supabase.from("user_permission_grants").delete().eq("id", grant.id);
    if (error) toast.error(error.message);
    else { setGrants((current) => current.filter((item) => item.id !== grant.id)); toast.success("Permission grant removed"); }
  }

  return <main className="min-h-[calc(100vh-61px)] bg-[#101011] px-4 py-7 text-slate-100 sm:px-7 lg:px-10"><div className="mx-auto max-w-6xl">
    <header className="mb-7"><p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">Administration</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">Scoped permissions</h1><p className="mt-1 text-sm text-slate-400">Keep the seven existing roles and assign additional duties to a person, department, or project.</p></header>
    <InviteUserForm roles={roles} configured={inviteConfigured} onInvited={(newUser) => { setUserOptions((current) => [newUser, ...current.filter((item) => item.id !== newUser.id)]); setUserId(newUser.id); }}/>
    <form onSubmit={addGrant} className="grid gap-4 rounded-2xl border border-white/[0.09] bg-[#171718] p-5 shadow-xl shadow-black/10 md:grid-cols-2 xl:grid-cols-5">
      <label className="text-xs font-medium text-slate-400">User<select value={userId} onChange={(event) => setUserId(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100">{userOptions.map((item) => <option key={item.id} value={item.id}>{item.full_name} · {item.email}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-400">Permission<select value={permissionId} onChange={(event) => setPermissionId(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100">{permissions.map((item) => <option key={item.id} value={item.id}>{item.name.replaceAll("_", " ")}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-400">Scope<select value={scope} onChange={(event) => { setScope(event.target.value as Scope); setScopeId(""); }} className="mt-2 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100"><option>Global</option><option>Department</option><option>Project</option></select></label>
      <label className="text-xs font-medium text-slate-400">{scope === "Global" ? "Expiry (optional)" : `${scope} *`}{scope === "Global" ? <input type="date" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100"/> : <select required value={scopeId} onChange={(event) => setScopeId(event.target.value)} className="mt-2 w-full rounded-lg border border-white/10 bg-[#101011] px-3 py-2.5 text-sm text-slate-100"><option value="">Choose {scope.toLowerCase()}</option>{scope === "Department" ? departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>) : projects.map((item) => <option key={item.id} value={item.id}>{item.project_reference} · {item.name}</option>)}</select>}</label>
      <div className="flex items-end"><button disabled={saving} type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-[#07130e] hover:bg-emerald-300 disabled:opacity-50"><ShieldPlus size={17}/>{saving ? "Saving…" : "Grant permission"}</button></div>
    </form>
    <section className="mt-8 overflow-hidden rounded-2xl border border-white/[0.09] bg-[#171718]"><header className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4"><div><h2 className="text-sm font-semibold">Active grants</h2><p className="mt-1 text-xs text-slate-500">Database policies enforce the same grant and scope.</p></div><span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-xs text-slate-400">{grants.length}</span></header>{grants.length ? <div className="divide-y divide-white/[0.06]">{grants.map((grant) => <div key={grant.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"><div className="min-w-0"><p className="truncate text-sm font-medium">{userMap.get(grant.user_id)?.full_name ?? "Unknown user"}<span className="font-normal text-slate-500"> · {permissionMap.get(grant.permission_id)?.name.replaceAll("_", " ") ?? "Permission"}</span></p><p className="mt-1 text-xs text-slate-500">{scopeLabel(grant)}{grant.expires_at ? ` · Expires ${new Date(grant.expires_at).toLocaleDateString("en-KE")}` : " · No expiry"}</p></div><button type="button" onClick={() => void removeGrant(grant)} aria-label="Remove permission grant" className="rounded-lg p-2 text-slate-500 hover:bg-rose-300/10 hover:text-rose-300"><Trash2 size={16}/></button></div>)}</div> : <div className="p-8 text-center text-sm text-slate-500">No additional permissions have been assigned.</div>}</section>
  </div></main>;
}
