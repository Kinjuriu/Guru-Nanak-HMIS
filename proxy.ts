import { NextResponse, type NextRequest } from "next/server";
import { isDemoEnabled } from "@/lib/demo-role";
import { supabaseConfigured } from "@/lib/supabase/env";
import { updateSession } from "@/lib/supabase/proxy";

function toLogin(request: NextRequest) {
  return NextResponse.redirect(new URL("/login", request.url));
}

export async function proxy(request: NextRequest) {
  const demo = isDemoEnabled();
  if (!supabaseConfigured()) return demo ? NextResponse.next() : toLogin(request);

  const { response, signedIn } = await updateSession(request);
  if (!signedIn && !demo) return toLogin(request);
  return response;
}

// Public files stay outside the proxy so the PWA manifest, service worker and
// icons load without a session.
export const config = {
  matcher: [
    "/((?!_next/|login(?:/|$)|manifest\\.webmanifest$|serwist/|icons/|apple-icon\\.png$|gnrsh-logo\\.png$|favicon\\.ico$).*)",
  ],
};
