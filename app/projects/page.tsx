import { AlertTriangle } from "lucide-react";
import { redirect } from "next/navigation";
import { ProjectsWorkspace } from "@/components/projects/projects-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

function SetupNotice({ message }: { message: string }) {
  return (
    <main className="min-h-screen bg-slate-50 p-5 sm:p-8">
      <div className="mx-auto max-w-3xl rounded-xl border border-amber-200 bg-white p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <h1 className="font-semibold text-slate-900">Projects workspace setup</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default async function ProjectsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: assignments, error: assignmentsError } = await supabase
    .from("user_roles")
    .select("role_id")
    .eq("user_id", user.id);

  if (assignmentsError) {
    return <SetupNotice message="Could not read your assigned role. Apply the Supabase migrations and refresh." />;
  }

  if (!assignments?.length) {
    return <SetupNotice message="Your account is signed in but has no application role. Assign a role in Supabase before managing projects." />;
  }

  const roleIds = assignments.map((assignment) => assignment.role_id);
  const [{ data: roleRows, error: rolesError }, { data: rolePermissionRows, error: rolePermissionsError }] =
    await Promise.all([
      supabase.from("roles").select("name").in("id", roleIds),
      supabase.from("role_permissions").select("permission_id").in("role_id", roleIds),
    ]);

  if (rolesError || rolePermissionsError) {
    return <SetupNotice message="Could not read the role permissions. Apply the latest Supabase migrations and refresh." />;
  }

  const permissionIds = (rolePermissionRows ?? []).map((row) => row.permission_id);
  const { data: permissionRows, error: permissionsError } = permissionIds.length
    ? await supabase.from("permissions").select("name").in("id", permissionIds)
    : { data: [], error: null };

  if (permissionsError) {
    return <SetupNotice message="Could not verify project permissions. Check the Supabase role and permission seed data." />;
  }

  const permissionNames = new Set((permissionRows ?? []).map((permission) => permission.name));
  const roleNames = (roleRows ?? []).map((role) => role.name.replaceAll("_", " "));
  const canManageProjects =
    permissionNames.has("manage_projects") || permissionNames.has("approve_projects");
  const canApproveProjects = permissionNames.has("approve_projects");
  const municipalityResult = await supabase
    .from("municipality_settings")
    .select("municipality_name")
    .limit(1)
    .maybeSingle();

  return (
    <WorkspaceShell
      active="projects"
      email={user.email ?? ""}
      roleNames={roleNames}
      municipalityName={municipalityResult.data?.municipality_name || "Municipality"}
    >
      <ProjectsWorkspace
        canManageProjects={canManageProjects}
        canPublish={permissionNames.has("publish_public_projects") || permissionNames.has("manage_settings")}
      />
    </WorkspaceShell>
  );
}
