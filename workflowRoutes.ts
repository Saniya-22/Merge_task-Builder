import type { FastifyInstance } from "fastify";
import {
  ApprovalStatus,
  ContractStatus,
  Prisma,
  ProposalStatus,
} from "@prisma/client";
import { prisma, withTenant } from "@mergetasks/database";
import {
  enqueueApprovalDecisionNotification,
  enqueueContractExecutedNotification,
  enqueueProposalSubmittedNotifications,
} from "./notificationEnqueue.js";

const MAX_PAGE = 100;
const DEFAULT_LIMIT = 25;

const DEFAULT_APPROVAL_STEPS: {
  stepOrder: number;
  departmentKey: string;
  label: string;
}[] = [
  { stepOrder: 1, departmentKey: "operations", label: "Operations" },
  { stepOrder: 2, departmentKey: "legal", label: "Legal" },
  { stepOrder: 3, departmentKey: "finance", label: "Finance" },
];

type DeptApproverConfig = Record<string, Set<string>>;
type RoleName = "MEMBER" | "APPROVER" | "MANAGER" | "ADMIN";

function parseEmailList(raw: string | undefined): Set<string> {
  const out = new Set<string>();
  for (const part of (raw ?? "").split(",")) {
    const email = part.trim().toLowerCase();
    if (email) out.add(email);
  }
  return out;
}

function loadDeptApproverConfig(): DeptApproverConfig {
  return {
    operations: parseEmailList(process.env.APPROVERS_OPERATIONS),
    legal: parseEmailList(process.env.APPROVERS_LEGAL),
    finance: parseEmailList(process.env.APPROVERS_FINANCE),
  };
}

function canUserDecideDepartment(
  cfg: DeptApproverConfig,
  departmentKey: string,
  email: string,
): boolean {
  const key = departmentKey.trim().toLowerCase();
  const allowed = cfg[key];
  if (!allowed || allowed.size === 0) {
    // Backward-compatible fallback: if no list configured for this department,
    // allow authenticated users in tenant.
    return true;
  }
  return allowed.has(email.trim().toLowerCase());
}

function hasAnyRole(userRole: string | undefined, allowed: RoleName[]): boolean {
  if (!userRole) return false;
  return allowed.includes(userRole as RoleName);
}

function tenantSlugFromRequest(
  headers: Record<string, string | string[] | undefined>,
): string {
  const raw = headers["x-tenant-slug"];
  const v = Array.isArray(raw) ? raw[0] : raw;
  return (v ?? "demo").trim() || "demo";
}

async function resolveTenantId(slug: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { slug },
    select: { id: true },
  });
  return tenant?.id ?? null;
}

async function recomputeProposalOutcome(
  tx: Prisma.TransactionClient,
  proposalId: string,
) {
  const approvals = await tx.proposalApproval.findMany({
    where: { proposalId },
    orderBy: { stepOrder: "asc" },
  });
  if (approvals.some((a) => a.status === ApprovalStatus.REJECTED)) {
    await tx.proposal.update({
      where: { id: proposalId },
      data: { status: ProposalStatus.REJECTED, decidedAt: new Date() },
    });
    return;
  }
  const actionable = approvals.filter((a) => a.status === ApprovalStatus.PENDING);
  if (actionable.length === 0) {
    const ok = approvals.every(
      (a) =>
        a.status === ApprovalStatus.APPROVED ||
        a.status === ApprovalStatus.WAIVED,
    );
    if (ok && approvals.length > 0) {
      await tx.proposal.update({
        where: { id: proposalId },
        data: { status: ProposalStatus.APPROVED, decidedAt: new Date() },
      });
    }
  }
}

export async function registerWorkflowRoutes(app: FastifyInstance): Promise<void> {
  const deptApprovers = loadDeptApproverConfig();

  app.post<{
    Body: {
      title?: string;
      brief?: string;
      rfp_text?: string;
      client_name?: string;
      client_email?: string;
      created_by_user_id?: string;
    };
  }>("/v1/proposals", async (request, reply) => {
    const auth = request.authUser;
    if (!auth) {
      return reply.status(401).send({
        error: "auth_required_for_proposal_create",
        hint: "Set X-Auth-Email (dev) or Bearer token (WorkOS)",
      });
    }
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }

    const title = (request.body?.title ?? "").trim();
    const brief = typeof request.body?.brief === "string" ? request.body.brief : "";
    if (!title) {
      return reply.status(400).send({ error: "title_required" });
    }
    if (!brief.trim()) {
      return reply.status(400).send({ error: "brief_required" });
    }

    const rfpText =
      typeof request.body?.rfp_text === "string" ? request.body.rfp_text : "";
    const clientName =
      typeof request.body?.client_name === "string"
        ? request.body.client_name.trim()
        : undefined;
    const clientEmail =
      typeof request.body?.client_email === "string"
        ? request.body.client_email.trim()
        : undefined;
    const createdByUserId = auth.id;

    const created = await withTenant(prisma, tenantId, (tx) =>
      tx.proposal.create({
        data: {
          tenantId,
          title,
          brief,
          rfpText: rfpText || null,
          clientName: clientName || null,
          clientEmail: clientEmail || null,
          createdByUserId: createdByUserId || null,
          status: ProposalStatus.DRAFT,
        },
        include: { approvals: true, contracts: true },
      }),
    );

    return reply.status(201).send(created);
  });

  app.get<{
    Querystring: { status?: string; limit?: string; cursor?: string };
  }>("/v1/proposals", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }

    const limit = Math.min(
      MAX_PAGE,
      Math.max(1, Number(request.query?.limit ?? DEFAULT_LIMIT) || DEFAULT_LIMIT),
    );
    const statusRaw = request.query?.status?.trim().toUpperCase();
    const status = Object.values(ProposalStatus).includes(
      statusRaw as ProposalStatus,
    )
      ? (statusRaw as ProposalStatus)
      : undefined;
    const cursor = request.query?.cursor?.trim();

    const where: Prisma.ProposalWhereInput = { tenantId };
    if (status) where.status = status;

    const list = await withTenant(prisma, tenantId, (tx) =>
      tx.proposal.findMany({
        where,
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          title: true,
          status: true,
          brief: true,
          clientName: true,
          clientEmail: true,
          submittedAt: true,
          decidedAt: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { approvals: true, contracts: true } },
        },
      }),
    );

    const hasMore = list.length > limit;
    const items = hasMore ? list.slice(0, limit) : list;
    const nextCursor = hasMore ? items[items.length - 1]?.id : null;

    return { items, nextCursor };
  });

  app.get<{
    Params: { proposalId: string };
  }>("/v1/proposals/:proposalId", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { proposalId } = request.params;

    const row = await withTenant(prisma, tenantId, (tx) =>
      tx.proposal.findFirst({
        where: { id: proposalId, tenantId },
        include: {
          approvals: { orderBy: { stepOrder: "asc" } },
          contracts: { orderBy: { createdAt: "desc" } },
        },
      }),
    );

    if (!row) {
      return reply.status(404).send({ error: "proposal_not_found" });
    }
    return row;
  });

  app.patch<{
    Params: { proposalId: string };
    Body: {
      title?: string;
      brief?: string;
      rfp_text?: string | null;
      client_name?: string | null;
      client_email?: string | null;
      ai_draft_snapshot?: string | null;
      ai_draft_model?: string | null;
    };
  }>("/v1/proposals/:proposalId", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { proposalId } = request.params;

    try {
      const updated = await withTenant(prisma, tenantId, async (tx) => {
        const cur = await tx.proposal.findFirst({
          where: { id: proposalId, tenantId },
        });
        if (!cur) return null;
        if (
          cur.status !== ProposalStatus.DRAFT &&
          cur.status !== ProposalStatus.REJECTED
        ) {
          const err = new Error("immutable");
          (err as { statusCode?: number }).statusCode = 409;
          throw err;
        }
        if (cur.status === ProposalStatus.REJECTED) {
          const bodyKeys = Object.keys(request.body ?? {}).filter(
            (k) => !["ai_draft_snapshot", "ai_draft_model"].includes(k),
          );
          if (bodyKeys.length > 0) {
            const err = new Error("rejected_use_reset");
            (err as { statusCode?: number }).statusCode = 409;
            throw err;
          }
        }

        const data: Prisma.ProposalUpdateInput = {};
        const b = request.body ?? {};
        if (typeof b.title === "string") data.title = b.title.trim();
        if (typeof b.brief === "string") data.brief = b.brief;
        if (b.rfp_text !== undefined) {
          data.rfpText =
            b.rfp_text === null ? null : String(b.rfp_text).slice(0, 12000);
        }
        if (b.client_name !== undefined) {
          data.clientName =
            b.client_name === null ? null : String(b.client_name);
        }
        if (b.client_email !== undefined) {
          data.clientEmail =
            b.client_email === null ? null : String(b.client_email);
        }
        if (b.ai_draft_snapshot !== undefined) {
          data.aiDraftSnapshot =
            b.ai_draft_snapshot === null ? null : String(b.ai_draft_snapshot);
          data.aiDraftAt = b.ai_draft_snapshot ? new Date() : null;
        }
        if (b.ai_draft_model !== undefined) {
          data.aiDraftModel =
            b.ai_draft_model === null ? null : String(b.ai_draft_model);
        }

        if (Object.keys(data).length === 0) {
          return tx.proposal.findFirst({
            where: { id: proposalId, tenantId },
            include: {
              approvals: { orderBy: { stepOrder: "asc" } },
              contracts: true,
            },
          });
        }

        return tx.proposal.update({
          where: { id: proposalId },
          data,
          include: {
            approvals: { orderBy: { stepOrder: "asc" } },
            contracts: true,
          },
        });
      });

      if (!updated) {
        return reply.status(404).send({ error: "proposal_not_found" });
      }
      return updated;
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      if (err.message === "immutable") {
        return reply.status(409).send({ error: "proposal_not_editable_in_status" });
      }
      if (err.message === "rejected_use_reset") {
        return reply.status(409).send({
          error: "proposal_rejected_reset_first",
          hint: "POST /v1/proposals/:id/reset-to-draft",
        });
      }
      throw e;
    }
  });

  app.post<{
    Params: { proposalId: string };
    Body: {
      steps?: { department_key: string; label?: string }[];
    };
  }>("/v1/proposals/:proposalId/submit-for-review", async (request, reply) => {
    const auth = request.authUser;
    if (!auth) {
      return reply.status(401).send({
        error: "auth_required_for_submit_review",
        hint: "Set X-Auth-Email (dev) or Bearer token (WorkOS)",
      });
    }
    if (!hasAnyRole(auth.role, ["APPROVER", "MANAGER", "ADMIN"])) {
      return reply.status(403).send({
        error: "role_forbidden_for_submit_review",
        hint: "Requires APPROVER, MANAGER, or ADMIN role",
      });
    }
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { proposalId } = request.params;

    const rawSteps = request.body?.steps;
    const steps =
      Array.isArray(rawSteps) && rawSteps.length > 0
        ? rawSteps.map((s, i) => ({
            stepOrder: i + 1,
            departmentKey: String(s.department_key || `step_${i + 1}`).slice(
              0,
              64,
            ),
            label: s.label?.slice(0, 128) || undefined,
          }))
        : DEFAULT_APPROVAL_STEPS;

    const result = await withTenant(prisma, tenantId, async (tx) => {
      const p = await tx.proposal.findFirst({
        where: { id: proposalId, tenantId },
        include: { approvals: true },
      });
      if (!p) return { error: "not_found" as const };
      if (p.status !== ProposalStatus.DRAFT) {
        return { error: "invalid_status" as const };
      }
      if (p.approvals.length > 0) {
        return { error: "approvals_exist" as const };
      }

      await tx.proposal.update({
        where: { id: proposalId },
        data: {
          status: ProposalStatus.IN_REVIEW,
          submittedAt: new Date(),
        },
      });

      await tx.proposalApproval.createMany({
        data: steps.map((s) => ({
          tenantId,
          proposalId,
          stepOrder: s.stepOrder,
          departmentKey: s.departmentKey,
          label: s.label ?? null,
          status: ApprovalStatus.PENDING,
        })),
      });

      return tx.proposal.findFirst({
        where: { id: proposalId, tenantId },
        include: { approvals: { orderBy: { stepOrder: "asc" } }, contracts: true },
      });
    });

    if (result && "error" in result) {
      if (result.error === "not_found") {
        return reply.status(404).send({ error: "proposal_not_found" });
      }
      if (result.error === "invalid_status") {
        return reply.status(409).send({ error: "proposal_must_be_draft" });
      }
      if (result.error === "approvals_exist") {
        return reply.status(409).send({ error: "proposal_already_submitted" });
      }
    }

    const proposal = result;
    if (!proposal) {
      return reply.status(404).send({ error: "proposal_not_found" });
    }
    const first = proposal.approvals[0];
    const firstStepSummary = first
      ? `${first.label ?? first.departmentKey} (step ${first.stepOrder})`
      : "—";
    void enqueueProposalSubmittedNotifications({
      tenantSlug: slug,
      tenantId,
      proposalId: proposal.id,
      title: proposal.title,
      firstStepSummary,
    }).catch((err) => {
      request.log.error({ err }, "notification_enqueue_failed");
    });

    return proposal;
  });

  app.post<{
    Params: { proposalId: string };
  }>("/v1/proposals/:proposalId/reset-to-draft", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { proposalId } = request.params;

    const row = await withTenant(prisma, tenantId, async (tx) => {
      const p = await tx.proposal.findFirst({
        where: { id: proposalId, tenantId },
      });
      if (!p) return null;
      if (p.status !== ProposalStatus.REJECTED) {
        return { bad: true as const };
      }
      await tx.proposalApproval.deleteMany({ where: { proposalId } });
      return tx.proposal.update({
        where: { id: proposalId },
        data: {
          status: ProposalStatus.DRAFT,
          submittedAt: null,
          decidedAt: null,
        },
        include: { approvals: true, contracts: true },
      });
    });

    if (row && "bad" in row) {
      return reply.status(409).send({ error: "only_rejected_can_reset" });
    }
    if (!row) {
      return reply.status(404).send({ error: "proposal_not_found" });
    }
    return row;
  });

  app.post<{
    Params: { proposalId: string; approvalId: string };
    Body: {
      approved?: boolean;
      comment?: string;
      decided_by_email?: string;
    };
  }>(
    "/v1/proposals/:proposalId/approvals/:approvalId/decide",
    async (request, reply) => {
      const slug = tenantSlugFromRequest(request.headers);
      const tenantId = await resolveTenantId(slug);
      if (!tenantId) {
        return reply.status(404).send({ error: "tenant_not_found", slug });
      }
      const { proposalId, approvalId } = request.params;
      const approved = Boolean(request.body?.approved);
      const comment =
        typeof request.body?.comment === "string" ? request.body.comment : "";
      const auth = request.authUser;
      if (!auth) {
        return reply.status(401).send({
          error: "auth_required_for_approval_decision",
          hint: "Set X-Auth-Email (dev) or Bearer token (WorkOS)",
        });
      }
      if (!hasAnyRole(auth.role, ["APPROVER", "MANAGER", "ADMIN"])) {
        return reply.status(403).send({
          error: "role_forbidden_for_approval_decision",
          hint: "Requires APPROVER, MANAGER, or ADMIN role",
        });
      }
      const decidedByEmail = auth.email;

      const out = await withTenant(prisma, tenantId, async (tx) => {
        const p = await tx.proposal.findFirst({
          where: { id: proposalId, tenantId },
        });
        if (!p) return { err: "no_proposal" as const };
        if (p.status !== ProposalStatus.IN_REVIEW) {
          return { err: "not_in_review" as const };
        }

        const next = await tx.proposalApproval.findFirst({
          where: { proposalId, status: ApprovalStatus.PENDING },
          orderBy: { stepOrder: "asc" },
        });
        if (!next || next.id !== approvalId) {
          return { err: "out_of_sequence" as const };
        }

        const appr = await tx.proposalApproval.findFirst({
          where: { id: approvalId, proposalId, tenantId },
        });
        if (!appr || appr.status !== ApprovalStatus.PENDING) {
          return { err: "bad_approval" as const };
        }
        if (!canUserDecideDepartment(deptApprovers, appr.departmentKey, auth.email)) {
          return { err: "forbidden_for_department" as const, departmentKey: appr.departmentKey };
        }

        await tx.proposalApproval.update({
          where: { id: approvalId },
          data: {
            status: approved ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED,
            comment: comment || null,
            decidedAt: new Date(),
            decidedByEmail,
            decidedByUserId: auth?.id ?? null,
          },
        });

        await recomputeProposalOutcome(tx, proposalId);

        return tx.proposal.findFirst({
          where: { id: proposalId, tenantId },
          include: { approvals: { orderBy: { stepOrder: "asc" } }, contracts: true },
        });
      });

      if (out && "err" in out) {
        const m = out.err;
        if (m === "no_proposal") {
          return reply.status(404).send({ error: "proposal_not_found" });
        }
        if (m === "not_in_review") {
          return reply.status(409).send({ error: "proposal_not_in_review" });
        }
        if (m === "out_of_sequence") {
          return reply
            .status(409)
            .send({ error: "approval_out_of_sequence", hint: "Resolve lowest stepOrder PENDING first" });
        }
        if (m === "bad_approval") {
          return reply.status(404).send({ error: "approval_not_found" });
        }
        if (m === "forbidden_for_department") {
          return reply.status(403).send({
            error: "approval_forbidden_for_user",
            hint: "User is not allowed for this department step",
          });
        }
      }

      const proposal = out;
      if (!proposal) {
        return reply.status(404).send({ error: "proposal_not_found" });
      }
      const decidedAppr = proposal.approvals.find((a) => a.id === approvalId);
      void enqueueApprovalDecisionNotification({
        tenantSlug: slug,
        tenantId,
        proposalId,
        proposalTitle: proposal.title,
        approvalId,
        approved,
        stepLabel:
          decidedAppr?.label ??
          decidedAppr?.departmentKey ??
          approvalId.slice(0, 8),
        comment: comment || undefined,
      }).catch((err) => {
        request.log.error({ err }, "notification_enqueue_failed");
      });

      return proposal;
    },
  );

  app.patch<{
    Params: { proposalId: string };
    Body: { status?: string };
  }>("/v1/proposals/:proposalId/status", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { proposalId } = request.params;
    const next = request.body?.status?.trim().toUpperCase();

    if (next !== "SENT" && next !== "ARCHIVED") {
      return reply.status(400).send({ error: "status_must_be_SENT_or_ARCHIVED" });
    }

    const row = await withTenant(prisma, tenantId, async (tx) => {
      const p = await tx.proposal.findFirst({
        where: { id: proposalId, tenantId },
      });
      if (!p) return null;
      if (next === "SENT" && p.status !== ProposalStatus.APPROVED) {
        return { bad: true as const };
      }
      if (next === "ARCHIVED" && p.status === ProposalStatus.ARCHIVED) {
        return { bad: true as const };
      }

      const status =
        next === "SENT" ? ProposalStatus.SENT : ProposalStatus.ARCHIVED;
      return tx.proposal.update({
        where: { id: proposalId },
        data: { status },
        include: { approvals: { orderBy: { stepOrder: "asc" } }, contracts: true },
      });
    });

    if (row && "bad" in row) {
      return reply.status(409).send({ error: "invalid_status_transition" });
    }
    if (!row) {
      return reply.status(404).send({ error: "proposal_not_found" });
    }
    return row;
  });

  app.post<{
    Params: { proposalId: string };
    Body: { title?: string; body?: string; template_key?: string };
  }>("/v1/proposals/:proposalId/contracts", async (request, reply) => {
    const auth = request.authUser;
    if (!auth) {
      return reply.status(401).send({
        error: "auth_required_for_contract_create",
        hint: "Set X-Auth-Email (dev) or Bearer token (WorkOS)",
      });
    }
    if (!hasAnyRole(auth.role, ["MANAGER", "ADMIN"])) {
      return reply.status(403).send({
        error: "role_forbidden_for_contract_update",
        hint: "Requires MANAGER or ADMIN role",
      });
    }
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { proposalId } = request.params;
    const title = (request.body?.title ?? "").trim();
    const bodyText = typeof request.body?.body === "string" ? request.body.body : "";
    const templateKey =
      typeof request.body?.template_key === "string"
        ? request.body.template_key.trim().slice(0, 128)
        : null;

    if (!title) {
      return reply.status(400).send({ error: "title_required" });
    }
    if (!bodyText.trim()) {
      return reply.status(400).send({ error: "body_required" });
    }

    const created = await withTenant(prisma, tenantId, async (tx) => {
      const p = await tx.proposal.findFirst({
        where: { id: proposalId, tenantId },
      });
      if (!p) return null;
      if (p.status === ProposalStatus.ARCHIVED) {
        return { bad: true as const };
      }
      return tx.contract.create({
        data: {
          tenantId,
          proposalId,
          title,
          body: bodyText,
          templateKey,
          status: ContractStatus.DRAFT,
        },
      });
    });

    if (created && "bad" in created) {
      return reply.status(409).send({ error: "cannot_attach_contract_archived" });
    }
    if (!created) {
      return reply.status(404).send({ error: "proposal_not_found" });
    }
    return reply.status(201).send(created);
  });

  app.get<{
    Params: { contractId: string };
  }>("/v1/contracts/:contractId", async (request, reply) => {
    const auth = request.authUser;
    if (!auth) {
      return reply.status(401).send({
        error: "auth_required_for_contract_update",
        hint: "Set X-Auth-Email (dev) or Bearer token (WorkOS)",
      });
    }
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { contractId } = request.params;

    const row = await withTenant(prisma, tenantId, (tx) =>
      tx.contract.findFirst({
        where: { id: contractId, tenantId },
        include: { proposal: { select: { id: true, title: true, status: true } } },
      }),
    );
    if (!row) {
      return reply.status(404).send({ error: "contract_not_found" });
    }
    return row;
  });

  app.patch<{
    Params: { contractId: string };
    Body: {
      title?: string;
      body?: string;
      status?: string;
    };
  }>("/v1/contracts/:contractId", async (request, reply) => {
    const slug = tenantSlugFromRequest(request.headers);
    const tenantId = await resolveTenantId(slug);
    if (!tenantId) {
      return reply.status(404).send({ error: "tenant_not_found", slug });
    }
    const { contractId } = request.params;

    const prevContract = await prisma.contract.findFirst({
      where: { id: contractId, tenantId },
      select: { status: true },
    });

    const row = await withTenant(prisma, tenantId, async (tx) => {
      const cur = await tx.contract.findFirst({
        where: { id: contractId, tenantId },
      });
      if (!cur) return null;

      const data: Prisma.ContractUpdateInput = {};
      const b = request.body ?? {};
      if (typeof b.title === "string") data.title = b.title.trim();
      if (typeof b.body === "string") data.body = b.body;

      if (b.status !== undefined) {
        const s = String(b.status).trim().toUpperCase();
        if (!Object.values(ContractStatus).includes(s as ContractStatus)) {
          return { bad: "status" as const };
        }
        const next = s as ContractStatus;
        if (cur.status === ContractStatus.EXECUTED && next !== ContractStatus.EXECUTED) {
          return { bad: "executed" as const };
        }
        if (cur.status === ContractStatus.VOID) {
          return { bad: "void" as const };
        }
        data.status = next;
        if (next === ContractStatus.EXECUTED) {
          data.executedAt = new Date();
        }
        if (next === ContractStatus.VOID) {
          data.voidedAt = new Date();
        }
      }

      if (Object.keys(data).length === 0) {
        return tx.contract.findFirst({
          where: { id: contractId, tenantId },
          include: { proposal: { select: { id: true, title: true, status: true } } },
        });
      }

      return tx.contract.update({
        where: { id: contractId },
        data,
        include: { proposal: { select: { id: true, title: true, status: true } } },
      });
    });

    if (row && "bad" in row) {
      if (row.bad === "status") {
        return reply.status(400).send({ error: "invalid_contract_status" });
      }
      if (row.bad === "executed") {
        return reply.status(409).send({ error: "contract_already_executed" });
      }
      if (row.bad === "void") {
        return reply.status(409).send({ error: "contract_is_void" });
      }
    }
    if (!row) {
      return reply.status(404).send({ error: "contract_not_found" });
    }

    const becameExecuted =
      prevContract &&
      prevContract.status !== ContractStatus.EXECUTED &&
      row.status === ContractStatus.EXECUTED;
    if (becameExecuted) {
      void enqueueContractExecutedNotification({
        tenantSlug: slug,
        tenantId,
        contractId: row.id,
        contractTitle: row.title,
        proposalId: row.proposal?.id ?? null,
        proposalTitle: row.proposal?.title ?? null,
      }).catch((err) => {
        request.log.error({ err }, "notification_enqueue_failed");
      });
    }

    return row;
  });
}
