import { redirect } from "next/navigation";
import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function InboxPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [rolesResult, settingsResult] = await Promise.all([
    supabase.from("user_roles").select("role_id").eq("user_id", user.id),
    supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle(),
  ]);

  const roleIds = (rolesResult.data ?? []).map((assignment) => assignment.role_id);
  const roleResult = roleIds.length
    ? await supabase.from("roles").select("name").in("id", roleIds)
    : { data: [], error: null };

  return (
    <WorkspaceShell
      active="inbox"
      email={user.email ?? ""}
      roleNames={(roleResult.data ?? []).map((role) => role.name.replaceAll("_", " "))}
      municipalityName={settingsResult.data?.municipality_name || "Municipality"}
    >
      <InboxWorkspace userId={user.id} />
    </WorkspaceShell>
  );
}
