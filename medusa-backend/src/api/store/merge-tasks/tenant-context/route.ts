import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";

/**
 * Handshake for storefront / BFF: translates `X-MergeTasks-Tenant-Slug`
 * into an internal Medusa Sales Channel ID so the Next.js storefront can
 * associate products and carts to the correct tenant.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const raw = req.headers["x-mergetasks-tenant-slug"];
  const tenantSlug =
    typeof raw === "string" ? raw.trim() || null : Array.isArray(raw)
      ? raw[0]?.trim() || null
      : null;

  if (!tenantSlug) {
    return res.status(200).json({
      ok: true,
      service: "mergetasks-medusa-bridge",
      tenant_slug: null,
      sales_channel_id: null,
      hint: "Send X-MergeTasks-Tenant-Slug to resolve context",
    });
  }

  // 1. Resolve Medusa Remote Query
  const query = req.scope.resolve("query");

  // 2. Query for sales_channels where metadata.tenant_slug == tenantSlug
  const { data: channels } = await query.graph({
    entity: "sales_channel",
    fields: ["id", "name", "metadata"],
    filters: {
      metadata: {
        tenant_slug: tenantSlug,
      },
    },
  });

  let matchingChannel = channels?.[0] || null;

  if (!matchingChannel) {
    // Fallback: Attempt fallback by name if metadata filtering hasn't caught it
    const { data: fallbackChannels } = await query.graph({
      entity: "sales_channel",
      fields: ["id", "name", "metadata"],
      filters: {
        name: tenantSlug,
      },
    });
    matchingChannel = fallbackChannels?.[0] || null;
  }

  return res.status(200).json({
    ok: true,
    service: "mergetasks-medusa-bridge",
    tenant_slug: tenantSlug,
    sales_channel_id: matchingChannel?.id || null,
    sales_channel_name: matchingChannel?.name || null,
    hint: matchingChannel
      ? `Mapped to Medusa Sales Channel: ${matchingChannel.id}`
      : "No Medusa sales channel found matching this tenant_slug. Please link one in Medusa Admin metadata.",
  });
}
