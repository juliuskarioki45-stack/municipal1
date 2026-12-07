import { redirect } from "next/navigation";
import { DeliveryWorkspace } from "@/components/projects/delivery-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function DeliveryPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: assignments } = await supabase.from("user_roles").select("role_id").eq("user_id", user.id);
  const roleIds = (assignments ?? []).map((item) => item.role_id);
  const [{ data: roles }, { data: grants }, { data: specialGrants }, { data: municipality }] = await Promise.all([
    roleIds.length ? supabase.from("roles").select("name").in("id", roleIds) : Promise.resolve({ data: [] }),
    roleIds.length ? supabase.from("role_permissions").select("permission_id").in("role_id", roleIds) : Promise.resolve({ data: [] }),
    supabase.from("user_permission_grants").select("permission_id,expires_at").eq("user_id", user.id),
    supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle(),
  ]);
  const ids = [...(grants ?? []).map((row) => row.permission_id), ...(specialGrants ?? []).filter((row) => !row.expires_at || new Date(row.expires_at).getTime() > Date.now()).map((row) => row.permission_id)];
  const { data: permissionRows } = ids.length ? await supabase.from("permissions").select("name").in("id", ids) : { data: [] };
  const permissions = (permissionRows ?? []).map((row) => row.name);
  return <WorkspaceShell active="delivery" email={user.email ?? ""} roleNames={(roles ?? []).map((role) => role.name.replaceAll("_", " "))} municipalityName={municipality?.municipality_name || "Municipality"}>
    <DeliveryWorkspace canManageProjects={permissions.includes("manage_projects")} canMonitor={permissions.includes("manage_monitoring")} canReviewProgress={permissions.some((name) => ["review_department_projects", "approve_projects", "manage_monitoring"].includes(name))}/>
  </WorkspaceShell>;
}
