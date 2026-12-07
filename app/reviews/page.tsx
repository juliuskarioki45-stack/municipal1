import { redirect } from "next/navigation";
import { ReviewWorkspace } from "@/components/projects/review-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function ReviewsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: assignments } = await supabase.from("user_roles").select("role_id").eq("user_id", user.id);
  const roleIds = (assignments ?? []).map((item) => item.role_id);
  const [{ data: roleRows }, { data: rolePermissions }, { data: grants }, { data: municipality }] = await Promise.all([
    roleIds.length ? supabase.from("roles").select("name").in("id", roleIds) : Promise.resolve({ data: [] }),
    roleIds.length ? supabase.from("role_permissions").select("permission_id").in("role_id", roleIds) : Promise.resolve({ data: [] }),
    supabase.from("user_permission_grants").select("permission_id,scope_department_id,scope_project_id,expires_at").eq("user_id", user.id),
    supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle(),
  ]);
  const permissionIds = [...new Set([...(rolePermissions ?? []), ...(grants ?? [])].map((row) => row.permission_id))];
  const { data: permissionRows } = permissionIds.length
    ? await supabase.from("permissions").select("id,name").in("id", permissionIds)
    : { data: [] };
  const permissionNames = new Map((permissionRows ?? []).map((permission) => [permission.id, permission.name]));
  const rolePermissionNames = (rolePermissions ?? []).map((row) => permissionNames.get(row.permission_id)).filter((name): name is string => Boolean(name));
  const scopedGrants = (grants ?? []).filter((grant) => !grant.expires_at || new Date(grant.expires_at).getTime() > Date.now()).map((grant) => ({
    permission: permissionNames.get(grant.permission_id) ?? "",
    departmentId: grant.scope_department_id,
    projectId: grant.scope_project_id,
  }));
  const roleNames = (roleRows ?? []).map((role) => role.name.replaceAll("_", " "));

  return <WorkspaceShell active="reviews" email={user.email ?? ""} roleNames={roleNames} municipalityName={municipality?.municipality_name || "Municipality"}>
    <ReviewWorkspace permissions={rolePermissionNames} scopedGrants={scopedGrants}/>
  </WorkspaceShell>;
}
