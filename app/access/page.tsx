import { redirect } from "next/navigation";
import { PermissionGrantsWorkspace } from "@/components/projects/permission-grants-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function AccessPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: assignments } = await supabase.from("user_roles").select("role_id").eq("user_id", user.id);
  const roleIds = (assignments ?? []).map((item) => item.role_id);
  const [{ data: roleRows }, { data: rolePermissions }, { data: municipality }] = await Promise.all([
    roleIds.length ? supabase.from("roles").select("name").in("id", roleIds) : Promise.resolve({ data: [] }),
    roleIds.length ? supabase.from("role_permissions").select("permission_id").in("role_id", roleIds) : Promise.resolve({ data: [] }),
    supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle(),
  ]);
  const roleNames = (roleRows ?? []).map((role) => role.name.replaceAll("_", " "));
  const permissionIds = (rolePermissions ?? []).map((row) => row.permission_id);
  const { data: rolePermissionRows } = permissionIds.length
    ? await supabase.from("permissions").select("name").in("id", permissionIds)
    : { data: [] };
  if (!(rolePermissionRows ?? []).some((permission) => permission.name === "manage_users")) redirect("/dashboard");

  const [{ data: users }, { data: permissions }, { data: departments }, { data: projects }, { data: grants }, { data: availableRoles }] = await Promise.all([
    supabase.from("profiles").select("id,full_name,email").eq("active", true).order("full_name"),
    supabase.from("permissions").select("id,name,description").order("name"),
    supabase.from("departments").select("id,name").eq("active", true).order("name"),
    supabase.from("projects").select("id,name,project_reference").order("created_at", { ascending: false }).limit(500),
    supabase.from("user_permission_grants").select("id,user_id,permission_id,scope_department_id,scope_project_id,expires_at,created_at").order("created_at", { ascending: false }),
    supabase.from("roles").select("name,description").order("name"),
  ]);
  const inviteConfigured = Boolean(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);

  return <WorkspaceShell active="access" email={user.email ?? ""} roleNames={roleNames} municipalityName={municipality?.municipality_name || "Municipality"}>
    <PermissionGrantsWorkspace users={users ?? []} permissions={permissions ?? []} departments={departments ?? []} projects={projects ?? []} initialGrants={grants ?? []} roles={(availableRoles ?? []).filter((role) => role.name !== "super_administrator" || roleNames.includes("super administrator"))} inviteConfigured={inviteConfigured}/>
  </WorkspaceShell>;
}
