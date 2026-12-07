import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export async function POST(request: NextRequest) {
  const wantsJson = request.headers.get("content-type")?.includes("application/json") ?? false;

  function errorResponse(message: string, status: number) {
    if (wantsJson) return NextResponse.json({ error: message }, { status });
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("error", status === 401 ? "credentials" : "request");
    return NextResponse.redirect(loginUrl, 303);
  }

  let credentials: z.infer<typeof credentialsSchema>;
  try {
    const body = wantsJson
      ? await request.json()
      : Object.fromEntries(await request.formData());
    const parsed = credentialsSchema.safeParse(body);
    if (!parsed.success) {
      return errorResponse("Enter a valid email and password.", 400);
    }
    credentials = parsed.data;
  } catch {
    return errorResponse("Invalid sign-in request.", 400);
  }

  let response = wantsJson
    ? NextResponse.json({ success: true })
    : NextResponse.redirect(new URL("/dashboard", request.url), 303);
  response.headers.set("Cache-Control", "no-store");

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = wantsJson
            ? NextResponse.json({ success: true })
            : NextResponse.redirect(new URL("/dashboard", request.url), 303);
          response.headers.set("Cache-Control", "no-store");
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  try {
    const { error } = await supabase.auth.signInWithPassword(credentials);
    if (error) {
      if (error.name === "AuthRetryableFetchError") {
        return errorResponse(
          "The sign-in service could not be reached. Check your connection and try again.",
          503,
        );
      }
      return errorResponse(error.message, 401);
    }
    return response;
  } catch {
    return errorResponse("The sign-in service could not be reached. Please try again.", 503);
  }
}
