import type { FastifyInstance } from "fastify";
import {
  resolveSupplierSearchAdapter,
  type SupplierSearchResult,
} from "@mergetasks/supplier-catalog";
import { cachedSupplierSearchJson } from "./supplierCache.js";

const adapter = resolveSupplierSearchAdapter();

function tenantSlugFromRequest(
  headers: Record<string, string | string[] | undefined>,
): string {
  const raw = headers["x-tenant-slug"];
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (v ?? "demo").trim() || "demo";
}

export async function registerSupplierRoutes(
  app: FastifyInstance,
): Promise<void> {
  app.get("/v1/integrations/suppliers/health", async () => ({
    ok: true,
    adapter: adapter.id,
    cache_ttl_sec: Number(process.env.SUPPLIER_SEARCH_CACHE_TTL_SEC ?? "120"),
    note:
      adapter.id === "stub"
        ? "Demo catalog. Set SUPPLIER_SEARCH_ADAPTER=http_json + SUPPLIER_HTTP_JSON_URL for remote JSON search."
        : "HTTP JSON catalog adapter active.",
  }));

  app.get<{
    Querystring: {
      q?: string;
      query?: string;
      limit?: string;
      cursor?: string;
    };
  }>("/v1/integrations/suppliers/search", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const rawQ = request.query.q ?? request.query.query ?? "";
    const q = typeof rawQ === "string" ? rawQ : "";
    const limitRaw = Number(request.query.limit ?? 25);
    const limit = Math.min(
      Math.max(Number.isFinite(limitRaw) ? limitRaw : 25, 1),
      100,
    );
    const cursor = request.query.cursor?.trim() || undefined;

    const ttl = Number(process.env.SUPPLIER_SEARCH_CACHE_TTL_SEC ?? "120");
    const cacheParts = JSON.stringify({
      adapter: adapter.id,
      q,
      limit,
      cursor: cursor ?? null,
    });

    try {
      const { data, cache } = await cachedSupplierSearchJson<SupplierSearchResult>(
        slug,
        cacheParts,
        ttl,
        () => adapter.search({ query: q, limit, cursor }, { tenantSlug: slug }),
      );
      return {
        tenant_slug: slug,
        items: data.items,
        next_cursor: data.nextCursor ?? null,
        cache,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return reply.status(502).send({
        error: "supplier_search_failed",
        message: message.slice(0, 500),
      });
    }
  });
}
