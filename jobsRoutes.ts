import type { FastifyInstance } from "fastify";
import { prisma, withTenant } from "@mergetasks/database";
import {
  JOB_AI_DRAFT_STUB,
  PLATFORM_QUEUE_NAME,
} from "@mergetasks/queues";
import { getPlatformQueue } from "./platformQueue.js";

function tenantSlugFromRequest(
  headers: Record<string, string | string[] | undefined>,
): string {
  const raw = headers["x-tenant-slug"];
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (v ?? "demo").trim() || "demo";
}

export async function registerJobRoutes(app: FastifyInstance): Promise<void> {
  app.post<{
    Body: { brief?: string; rfp_text?: string; proposal_id?: string };
  }>("/v1/jobs/ai-draft-stub", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const brief = request.body?.brief;
    const rfpRaw = request.body?.rfp_text;
    if (typeof brief !== "string") {
      return reply.status(400).send({ error: "brief_required" });
    }
    if (brief.length > 12_000) {
      return reply.status(400).send({ error: "brief_too_long" });
    }
    if (rfpRaw !== undefined && typeof rfpRaw !== "string") {
      return reply.status(400).send({ error: "rfp_text_invalid" });
    }
    const rfpText = typeof rfpRaw === "string" ? rfpRaw : "";
    if (rfpText.length > 12_000) {
      return reply.status(400).send({ error: "rfp_text_too_long" });
    }
    if (!brief.trim() && !rfpText.trim()) {
      return reply.status(400).send({ error: "brief_or_rfp_required" });
    }

    const tenant = await prisma.tenant.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!tenant) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }

    const proposalIdRaw = request.body?.proposal_id?.trim();
    if (proposalIdRaw) {
      const ok = await withTenant(prisma, tenant.id, (tx) =>
        tx.proposal.findFirst({
          where: { id: proposalIdRaw, tenantId: tenant.id },
          select: { id: true },
        }),
      );
      if (!ok) {
        return reply.status(404).send({ error: "proposal_not_found" });
      }
    }

    const q = getPlatformQueue();
    const job = await q.add(
      JOB_AI_DRAFT_STUB,
      {
        tenantId: tenant.id,
        tenantSlug: slug,
        brief,
        rfpText,
        ...(proposalIdRaw ? { proposalId: proposalIdRaw } : {}),
      },
      {
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );

    return reply.status(202).send({
      jobId: String(job.id),
      queue: PLATFORM_QUEUE_NAME,
      name: JOB_AI_DRAFT_STUB,
    });
  });

  app.get<{
    Params: { jobId: string };
  }>("/v1/jobs/:jobId", async (request, reply) => {
    const q = getPlatformQueue();
    const job = await q.getJob(request.params.jobId);
    if (!job) {
      return reply.status(404).send({ error: "job_not_found" });
    }

    const state = await job.getState();
    return {
      id: String(job.id),
      name: job.name,
      state,
      progress: job.progress,
      returnvalue: job.returnvalue,
      failedReason: job.failedReason,
    };
  });
}
