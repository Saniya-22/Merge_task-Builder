import "./env.js";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { prisma, withTenant } from "@mergetasks/database";
import { resolveAuthUser } from "./auth/resolveAuthUser.js";
import { registerContractTemplateRoutes } from "./contractTemplateRoutes.js";
import { registerEventStreamRoutes } from "./eventStreamRoutes.js";
import { registerJobRoutes } from "./jobsRoutes.js";
import { registerMedusaWebhookRoutes } from "./medusaWebhookRoutes.js";
import { closePlatformQueue } from "./platformQueue.js";
import { closeSupplierCacheRedis } from "./supplierCache.js";
import { registerSupplierRoutes } from "./supplierRoutes.js";
import { registerWorkflowRoutes } from "./workflowRoutes.js";

const API_PORT = Number(process.env.API_PORT ?? 4000);
const API_HOST = process.env.API_HOST ?? "0.0.0.0";

const app = Fastify({
  logger: true,
});

await app.register(helmet);
await app.register(cors, {
  origin: [
    /^http:\/\/localhost:\d+$/,
    /^http:\/\/127\.0\.0\.1:\d+$/,
  ],
  credentials: true,
  allowedHeaders: [
    "Content-Type",
    "X-Tenant-Slug",
    "Authorization",
    "X-Auth-Email",
    "X-Medusa-Webhook-Secret",
  ],
});
await app.register(rateLimit, {
  max: 200,
  timeWindow: "1 minute",
  allowList: (request) => {
    const path = request.url.split("?")[0] ?? "";
    return path === "/v1/events/stream";
  },
});

app.addHook("preHandler", async (request) => {
  const path = request.raw.url?.split("?")[0] ?? "";
  if (path === "/health") {
    request.authUser = null;
    return;
  }
  const raw = request.headers["x-tenant-slug"];
  const slug = (Array.isArray(raw) ? raw[0] : raw)?.trim() || "demo";
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true },
  });
  request.authUser = await resolveAuthUser(request.headers, tenant?.id ?? null);
});

app.get("/health", async () => ({
  ok: true,
  service: "mergetasks-api",
  time: new Date().toISOString(),
}));

app.get("/v1/tenant/context", async (request, reply) => {
  const slug =
    (request.headers["x-tenant-slug"] as string | undefined)?.trim() ||
    "demo";

  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true, slug: true, name: true, createdAt: true },
  });

  if (!tenant) {
    return reply.status(404).send({ error: "tenant_not_found", slug });
  }

  const users = await withTenant(prisma, tenant.id, (tx) =>
    tx.user.findMany({
      select: { id: true, email: true, name: true },
      orderBy: { email: "asc" },
    }),
  );

  return {
    tenant,
    users,
  };
});

app.get("/v1/auth/me", async (request) => ({
  user: request.authUser,
  workos_jwks_configured: Boolean(process.env.WORKOS_JWT_JWKS_URL?.trim()),
  dev_headers_enabled: process.env.AUTH_DEV_HEADERS === "true",
}));

await registerWorkflowRoutes(app);
await registerContractTemplateRoutes(app);
await registerEventStreamRoutes(app);
await registerMedusaWebhookRoutes(app);
await registerSupplierRoutes(app);
await registerJobRoutes(app);

app.addHook("onClose", async () => {
  await closePlatformQueue();
  await closeSupplierCacheRedis();
});

try {
  await app.listen({ port: API_PORT, host: API_HOST });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
