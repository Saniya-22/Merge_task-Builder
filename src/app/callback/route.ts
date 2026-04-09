import type { NextRequest } from "next/server";
import { handleAuth } from "@workos-inc/authkit-nextjs";
import { provisionWorkosUser } from "@/lib/provisionWorkosUser";
import { isWorkOSEnabled } from "@/lib/workosEnabled";

function parseTenantSlug(state: string | undefined): string {
  if (!state) return "demo";
  try {
    const o = JSON.parse(state) as { tenantSlug?: string };
    return o.tenantSlug?.trim() || "demo";
  } catch {
    return "demo";
  }
}

const authHandler = handleAuth({
  returnPathname: "/workflow",
  onSuccess: async ({ user, state }) => {
    const tenantSlug = parseTenantSlug(state);
    await provisionWorkosUser({
      workosUserId: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      tenantSlug,
    });
  },
});

export function GET(request: NextRequest) {
  if (!isWorkOSEnabled()) {
    return new Response(
      "WorkOS is not configured (set WORKOS_CLIENT_ID, WORKOS_API_KEY, WORKOS_COOKIE_PASSWORD).",
      { status: 503 },
    );
  }
  return authHandler(request);
}
