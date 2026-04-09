import type { FastifyInstance } from "fastify";

/**
 * Stub endpoint for Medusa → MergeTasks order / fulfillment webhooks.
 * Wire Medusa subscribers to POST here with shared secret in production.
 */
export async function registerMedusaWebhookRoutes(
  app: FastifyInstance,
): Promise<void> {
  app.post<{
    Body: unknown;
  }>("/v1/integrations/medusa/webhooks/order", async (request, reply) => {
    const secret = process.env.MEDUSA_WEBHOOK_SECRET?.trim();
    if (secret) {
      const h = request.headers["x-medusa-webhook-secret"];
      const v = Array.isArray(h) ? h[0] : h;
      if (v !== secret) {
        return reply.status(401).send({ error: "medusa_webhook_unauthorized" });
      }
    }

    const body = request.body;
    request.log.info(
      { event: "medusa_order_webhook_received", payload: body },
      "Medusa order webhook (stub — persist or enqueue here later)",
    );

    return reply.status(202).send({
      ok: true,
      received: true,
      hint: "Stub only: connect to workflow or BullMQ when order flow is defined.",
    });
  });
}
