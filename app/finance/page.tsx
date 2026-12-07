import { redirect } from "next/navigation";
import { FinanceWorkspace } from "@/components/operations/finance-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function FinancePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: assignments } = await supabase.from("user_roles").select("role_id").eq("user_id", user.id);
  const roleIds = (assignments ?? []).map((item) => item.role_id);
  const [{ data: roles }, { data: roleGrants }, { data: municipality }] = await Promise.all([
    roleIds.length ? supabase.from("roles").select("name").in("id", roleIds) : Promise.resolve({ data: [] }),
    roleIds.length ? supabase.from("role_permissions").select("permission_id").in("role_id", roleIds) : Promise.resolve({ data: [] }),
    supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle(),
  ]);
  const permissionIds = (roleGrants ?? []).map((row) => row.permission_id);
  const { data: permissionRows } = permissionIds.length ? await supabase.from("permissions").select("name").in("id", permissionIds) : { data: [] };
  const permissions = (permissionRows ?? []).map((row) => row.name);
  return <WorkspaceShell active="finance" email={user.email ?? ""} roleNames={(roles ?? []).map((role) => role.name.replaceAll("_", " "))} municipalityName={municipality?.municipality_name || "Municipality"}>
    <FinanceWorkspace permissions={permissions} userId={user.id}/>
  </WorkspaceShell>;
}
