import type { FastifyInstance } from "fastify";
import { prisma } from "@mergetasks/database";

/**
 * Server-Sent Events endpoint for future in-app / workflow notifications.
 * Today: heartbeats + hello; connect workers or subscribers here later.
 */
export async function registerEventStreamRoutes(
  app: FastifyInstance,
): Promise<void> {
  const heartbeatMs = Math.max(
    5000,
    Number(process.env.EVENTS_STREAM_HEARTBEAT_MS ?? 15000) || 15000,
  );

  app.get("/v1/events/stream", async (request, reply) => {
    const q = request.query as { tenant?: string };
    const slug = (q.tenant ?? "").trim() || "demo";
    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, slug: true, name: true },
    });
    if (!tenant) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }

    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });

    const send = (event: string, data: unknown) => {
      reply.raw.write(`event: ${event}\n`);
      reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    send("hello", {
      service: "mergetasks-api",
      tenant: { slug: tenant.slug, name: tenant.name },
      capabilities: ["heartbeat", "notifications_placeholder"],
    });

    const interval = setInterval(() => {
      send("ping", { t: new Date().toISOString() });
    }, heartbeatMs);

    await new Promise<void>((resolve) => {
      const done = () => {
        clearInterval(interval);
        resolve();
      };
      request.raw.on("close", done);
      request.raw.on("error", done);
    });
  });
}
