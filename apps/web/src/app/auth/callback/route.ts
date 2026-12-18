import { NextResponse, type NextRequest } from "next/server";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next") ?? "/dashboard";
  const target = resolveSafeRedirect(next, requestUrl.origin);

  if (code) {
    const supabase = await createSupabaseServerClient();
    const result = await supabase?.auth.exchangeCodeForSession(code);
    if (result?.error) {
      return NextResponse.redirect(
        new URL("/login?error=auth_callback_failed", requestUrl.origin),
      );
    }
  }
  return NextResponse.redirect(target);
}

function resolveSafeRedirect(next: string, origin: string): URL {
  const fallback = new URL("/dashboard", origin);
  try {
    const candidate = new URL(next, origin);
    if (candidate.origin !== origin || !candidate.pathname.startsWith("/")) {
      return fallback;
    }
    return candidate;
  } catch {
    return fallback;
  }
}
