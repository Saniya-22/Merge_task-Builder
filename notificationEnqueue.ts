import {
  JOB_NOTIFY_EMAIL,
  type NotifyEmailJobData,
} from "@mergetasks/queues";
import { getPlatformQueue } from "./platformQueue.js";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function splitRecipients(raw: string): string[] {
  return raw
    .split(/[,;]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Primary workflow inbox: submit + approval decisions. */
function workflowNotifyRecipients(): string[] {
  const w = process.env.NOTIFY_WORKFLOW_TO?.trim();
  if (w) return splitRecipients(w);
  const legacy = process.env.NOTIFY_SUBMIT_REVIEW_TO?.trim();
  if (!legacy) return [];
  return splitRecipients(legacy);
}

/** Contract executed; falls back to workflow list if unset. */
function contractExecutedRecipients(): string[] {
  const c = process.env.NOTIFY_CONTRACT_EXECUTED_TO?.trim();
  if (c) return splitRecipients(c);
  return workflowNotifyRecipients();
}

/**
 * Enqueues notify-email with a stable jobId so BullMQ does not duplicate the same logical send on retries.
 */
async function addNotifyJob(
  payload: NotifyEmailJobData,
  jobId: string,
): Promise<void> {
  const q = getPlatformQueue();
  try {
    await q.add(JOB_NOTIFY_EMAIL, payload, {
      jobId,
      removeOnComplete: 500,
      removeOnFail: 1000,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/exists|duplicate|already/i.test(msg)) return;
    throw e;
  }
}

export async function enqueueProposalSubmittedNotifications(params: {
  tenantSlug: string;
  tenantId: string;
  proposalId: string;
  title: string;
  firstStepSummary: string;
}): Promise<void> {
  const to = workflowNotifyRecipients();
  if (to.length === 0) return;

  const payload: NotifyEmailJobData = {
    to,
    subject: `[${params.tenantSlug}] Proposal submitted: ${params.title}`,
    text: `Proposal "${params.title}" (${params.proposalId}) was submitted for review.\n\nTenant: ${params.tenantSlug}\nFirst gate: ${params.firstStepSummary}\n`,
    html: `<p>Proposal <strong>${escapeHtml(params.title)}</strong> (<code>${escapeHtml(params.proposalId)}</code>) was submitted for review.</p><p>Tenant: <strong>${escapeHtml(params.tenantSlug)}</strong><br/>First gate: ${escapeHtml(params.firstStepSummary)}</p>`,
    templateKey: "proposal_submitted_for_review",
    meta: {
      proposalId: params.proposalId,
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
    },
  };

  await addNotifyJob(payload, `mt:notify:proposal:submit:${params.proposalId}`);
}

export async function enqueueApprovalDecisionNotification(params: {
  tenantSlug: string;
  tenantId: string;
  proposalId: string;
  proposalTitle: string;
  approvalId: string;
  approved: boolean;
  stepLabel: string;
  comment?: string;
}): Promise<void> {
  const to = workflowNotifyRecipients();
  if (to.length === 0) return;

  const verb = params.approved ? "Approved" : "Rejected";
  const commentBlock = params.comment?.trim()
    ? `\nComment: ${params.comment.trim()}\n`
    : "\n";

  const payload: NotifyEmailJobData = {
    to,
    subject: `[${params.tenantSlug}] ${verb}: ${params.proposalTitle}`,
    text: `Approval step "${params.stepLabel}" was ${verb.toLowerCase()} for proposal "${params.proposalTitle}" (${params.proposalId}).${commentBlock}Tenant: ${params.tenantSlug}\n`,
    html: `<p>Approval <strong>${escapeHtml(params.stepLabel)}</strong> was <strong>${verb}</strong> for proposal <strong>${escapeHtml(params.proposalTitle)}</strong> (<code>${escapeHtml(params.proposalId)}</code>).</p>${params.comment?.trim() ? `<p>Comment: ${escapeHtml(params.comment.trim())}</p>` : ""}<p>Tenant: ${escapeHtml(params.tenantSlug)}</p>`,
    templateKey: params.approved
      ? "approval_step_approved"
      : "approval_step_rejected",
    meta: {
      proposalId: params.proposalId,
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
      approvalId: params.approvalId,
    },
  };

  await addNotifyJob(payload, `mt:notify:approval:decide:${params.approvalId}`);
}

export async function enqueueContractExecutedNotification(params: {
  tenantSlug: string;
  tenantId: string;
  contractId: string;
  contractTitle: string;
  proposalId: string | null;
  proposalTitle: string | null;
}): Promise<void> {
  const to = contractExecutedRecipients();
  if (to.length === 0) return;

  const propLine = params.proposalTitle
    ? `Proposal: ${params.proposalTitle} (${params.proposalId ?? "—"})\n`
    : "";

  const payload: NotifyEmailJobData = {
    to,
    subject: `[${params.tenantSlug}] Contract executed: ${params.contractTitle}`,
    text: `Contract "${params.contractTitle}" (${params.contractId}) was marked EXECUTED.\n\n${propLine}Tenant: ${params.tenantSlug}\n`,
    html: `<p>Contract <strong>${escapeHtml(params.contractTitle)}</strong> (<code>${escapeHtml(params.contractId)}</code>) was marked <strong>EXECUTED</strong>.</p>${params.proposalTitle ? `<p>Proposal: ${escapeHtml(params.proposalTitle)} (<code>${escapeHtml(params.proposalId ?? "")}</code>)</p>` : ""}<p>Tenant: ${escapeHtml(params.tenantSlug)}</p>`,
    templateKey: "contract_executed",
    meta: {
      contractId: params.contractId,
      tenantId: params.tenantId,
      tenantSlug: params.tenantSlug,
      proposalId: params.proposalId ?? "",
    },
  };

  await addNotifyJob(payload, `mt:notify:contract:executed:${params.contractId}`);
}
