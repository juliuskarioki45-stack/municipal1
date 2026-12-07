import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const inviteSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  roleName: z.enum([
    "super_administrator",
    "municipality_administrator",
    "project_manager",
    "monitoring_evaluation_officer",
    "finance_officer",
    "procurement_officer",
    "auditor",
  ]),
});

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Invitation request origin is not allowed." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to invite users." }, { status: 401 });

  const { data: canManageUsers, error: permissionError } = await supabase.rpc("has_permission", {
    permission_name: "manage_users",
  });
  if (permissionError || !canManageUsers) {
    return NextResponse.json({ error: "You do not have permission to invite users." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid invitation request." }, { status: 400 });
  }

  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid name, email, and role." }, { status: 400 });
  }

  if (parsed.data.roleName === "super_administrator") {
    const { data: isSuperAdmin } = await supabase.rpc("has_role", { role_name: "super_administrator" });
    if (!isSuperAdmin) {
      return NextResponse.json({ error: "Only a super administrator can assign this role." }, { status: 403 });
    }
  }

  const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secretKey) {
    return NextResponse.json(
      { error: "User invitations are not configured. Add SUPABASE_SECRET_KEY to the server environment and restart the app." },
      { status: 503 },
    );
  }

  const admin = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    secretKey,
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
  );
  const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
    data: { full_name: parsed.data.fullName },
    redirectTo: new URL("/auth/callback", request.url).toString(),
  });
  if (error || !data.user) {
    return NextResponse.json(
      { error: error?.message ?? "The invitation could not be created." },
      { status: 400 },
    );
  }

  const { error: roleError } = await supabase.rpc("assign_user_role", {
    p_user_id: data.user.id,
    p_role_name: parsed.data.roleName,
  });
  if (roleError) {
    return NextResponse.json(
      { error: "The invite was sent, but role assignment failed. Do not send another invite; contact a super administrator." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    user: { id: data.user.id, full_name: parsed.data.fullName, email: data.user.email ?? parsed.data.email },
  }, { status: 201 });
}
