import { redirect } from "next/navigation";
import { OperationsHubWorkspace } from "@/components/operations/operations-hub-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function OperationsPage(){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:assignments}=await supabase.from("user_roles").select("role_id").eq("user_id",user.id);const roleIds=(assignments??[]).map((item)=>item.role_id);
 const[{data:roles},{data:rolePermissions},{data:grants},{data:municipality}]=await Promise.all([roleIds.length?supabase.from("roles").select("name").in("id",roleIds):Promise.resolve({data:[]}),roleIds.length?supabase.from("role_permissions").select("permission_id").in("role_id",roleIds):Promise.resolve({data:[]}),supabase.from("user_permission_grants").select("permission_id,expires_at").eq("user_id",user.id),supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle()]);
 const ids=[...new Set([...(rolePermissions??[]),...(grants??[]).filter((g)=>!g.expires_at||new Date(g.expires_at).getTime()>Date.now()).map((g)=>({permission_id:g.permission_id}))].map((row)=>row.permission_id))];const{data:permissionRows}=ids.length?await supabase.from("permissions").select("name").in("id",ids):{data:[]};
 return <WorkspaceShell active="operations" email={user.email??""} roleNames={(roles??[]).map((role)=>role.name.replaceAll("_"," "))} municipalityName={municipality?.municipality_name||"Municipality"}><OperationsHubWorkspace permissions={(permissionRows??[]).map((item)=>item.name)} userId={user.id}/></WorkspaceShell>;
}
