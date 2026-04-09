import { createRemoteJWKSet, jwtVerify } from "jose";
import { prisma } from "@mergetasks/database";

type Headers = Record<string, string | string[] | undefined>;

const JWKS_CACHE = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function resolveWorkOsJwksUrl(): string | null {
  const explicit = process.env.WORKOS_JWT_JWKS_URL?.trim();
  if (explicit) return explicit;
  const cid = process.env.WORKOS_CLIENT_ID?.trim();
  if (cid) return `https://api.workos.com/sso/jwks/${cid}`;
  return null;
}

function getJwks(url: string) {
  let jwks = JWKS_CACHE.get(url);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(url));
    JWKS_CACHE.set(url, jwks);
  }
  return jwks;
}

/**
 * Optional auth: WorkOS access JWT (JWKS from client id or WORKOS_JWT_JWKS_URL),
 * or dev header when AUTH_DEV_HEADERS=true.
 */
export async function resolveAuthUser(
  headers: Headers,
  tenantId: string | null,
): Promise<{ id: string; email: string; role: string } | null> {
  const authRaw = headers.authorization;
  const authStr = Array.isArray(authRaw) ? authRaw[0] : authRaw;
  const jwksUrl = resolveWorkOsJwksUrl();

  if (authStr?.startsWith("Bearer ") && jwksUrl && tenantId) {
    const token = authStr.slice(7).trim();
    if (!token) return null;
    try {
      const JWKS = getJwks(jwksUrl);
      const issuer =
        process.env.WORKOS_JWT_ISSUER?.trim() || "https://api.workos.com";
      const audience =
        process.env.WORKOS_JWT_AUDIENCE?.trim() ||
        process.env.WORKOS_CLIENT_ID?.trim() ||
        undefined;
      const { payload } = await jwtVerify(token, JWKS, {
        issuer,
        audience,
      });

      const email =
        typeof payload.email === "string" ? payload.email : null;
      const sub = typeof payload.sub === "string" ? payload.sub : null;

      if (email) {
        const user = await prisma.user.findFirst({
          where: { tenantId, email },
        });
        if (user) return { id: user.id, email: user.email, role: user.role };
      }
      if (sub) {
        const user = await prisma.user.findFirst({
          where: { tenantId, workosUserId: sub },
        });
        if (user) return { id: user.id, email: user.email, role: user.role };
      }
    } catch {
      return null;
    }
    return null;
  }

  if (process.env.AUTH_DEV_HEADERS === "true" && tenantId) {
    const raw = headers["x-auth-email"];
    const xh = Array.isArray(raw) ? raw[0] : raw;
    const email = xh?.trim();
    if (email) {
      const user = await prisma.user.findFirst({
        where: { tenantId, email },
      });
      return user ? { id: user.id, email: user.email, role: user.role } : null;
    }
  }

  return null;
}
