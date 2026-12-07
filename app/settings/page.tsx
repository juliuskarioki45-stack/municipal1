import { redirect } from "next/navigation";
import { AccountSecurityPanel } from "@/components/auth/account-security-panel";
import { SettingsWorkspace } from "@/components/admin/settings-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: roles } = await supabase.from("user_roles").select("role_id").eq("user_id", user.id);
  const roleIds = (roles ?? []).map((row) => row.role_id);
  const [{ data: roleNames }, { data: roleGrants }, { data: municipality }] = await Promise.all([
    roleIds.length ? supabase.from("roles").select("name").in("id", roleIds) : Promise.resolve({ data: [] }),
    roleIds.length ? supabase.from("role_permissions").select("permission_id").in("role_id", roleIds) : Promise.resolve({ data: [] }),
    supabase.from("municipality_settings").select("*").limit(1).maybeSingle(),
  ]);
  const permissionIds = (roleGrants ?? []).map((row) => row.permission_id);
  const [{ data: permissionRows }, { data: departments }, { data: categories }] = await Promise.all([
    permissionIds.length ? supabase.from("permissions").select("name").in("id", permissionIds) : Promise.resolve({ data: [] }),
    supabase.from("departments").select("id,name,code,description,active").order("name"),
    supabase.from("project_categories").select("id,name,code,description,active").order("name"),
  ]);
  const permissions = (permissionRows ?? []).map((item) => item.name);
  const names = (roleNames ?? []).map((item) => item.name.replaceAll("_", " "));
  return <WorkspaceShell active="settings" email={user.email ?? ""} roleNames={names} municipalityName={municipality?.municipality_name || "Municipality"}>
    <div className="bg-[#101011] px-4 pt-7 text-slate-100 sm:px-7 lg:px-10"><div className="mx-auto max-w-7xl"><AccountSecurityPanel email={user.email ?? ""}/></div></div>
    <SettingsWorkspace initialSettings={municipality} initialDepartments={departments ?? []} initialCategories={categories ?? []} permissions={permissions}/>
  </WorkspaceShell>;
}
