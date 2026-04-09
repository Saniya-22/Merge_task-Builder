import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

function tenantSlugFromRequest(request: NextRequest): string {
  const host = request.headers.get("host") ?? "";
  let slug = process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ?? "demo";

  if (host.includes("localhost") || host.startsWith("127.")) {
    const tenantParam = request.nextUrl.searchParams.get("tenant");
    if (tenantParam) {
      slug = tenantParam.trim() || slug;
    }
  } else {
    const first = host.split(":")[0]?.split(".")[0];
    if (first && first !== "www") {
      slug = first;
    }
  }

  return slug;
}

function workosEnvReady(): boolean {
  return Boolean(
    process.env.WORKOS_CLIENT_ID?.trim() &&
      process.env.WORKOS_API_KEY?.trim() &&
      process.env.WORKOS_COOKIE_PASSWORD?.trim(),
  );
}

export default async function middleware(request: NextRequest) {
  const slug = tenantSlugFromRequest(request);

  if (!workosEnvReady()) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-tenant-slug", slug);
    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  const { authkit, partitionAuthkitHeaders, applyResponseHeaders } = await import(
    "@workos-inc/authkit-nextjs",
  );

  const { session, headers, authorizationUrl } = await authkit(request);
  const { requestHeaders, responseHeaders } = partitionAuthkitHeaders(
    request,
    headers,
  );
  requestHeaders.set("x-tenant-slug", slug);

  if (
    process.env.WORKOS_PROTECT_WORKFLOW === "true" &&
    request.nextUrl.pathname.startsWith("/workflow") &&
    !session.user &&
    authorizationUrl
  ) {
    const res = NextResponse.redirect(authorizationUrl);
    applyResponseHeaders(res, responseHeaders);
    return res;
  }

  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });
  applyResponseHeaders(res, responseHeaders);
  return res;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
