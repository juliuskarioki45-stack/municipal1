import { redirect } from "next/navigation";
import { ReportsWorkspace } from "@/components/operations/reports-workspace";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { createClient } from "@/lib/supabase/server";

export default async function ReportsPage(){
 const supabase=await createClient();const{data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");
 const{data:assignments}=await supabase.from("user_roles").select("role_id").eq("user_id",user.id);const roleIds=(assignments??[]).map((item)=>item.role_id);
 const[{data:roles},{data:rolePermissions},{data:municipality}]=await Promise.all([roleIds.length?supabase.from("roles").select("name").in("id",roleIds):Promise.resolve({data:[]}),roleIds.length?supabase.from("role_permissions").select("permission_id").in("role_id",roleIds):Promise.resolve({data:[]}),supabase.from("municipality_settings").select("municipality_name").limit(1).maybeSingle()]);
 const ids=(rolePermissions??[]).map((row)=>row.permission_id);const{data:rows}=ids.length?await supabase.from("permissions").select("name").in("id",ids):{data:[]};if(!(rows??[]).some((row)=>row.name==="generate_reports"))redirect("/dashboard");
 return <WorkspaceShell active="reports" email={user.email??""} roleNames={(roles??[]).map((role)=>role.name.replaceAll("_"," "))} municipalityName={municipality?.municipality_name||"Municipality"}><ReportsWorkspace municipalityName={municipality?.municipality_name||"Municipality"}/></WorkspaceShell>;
}
