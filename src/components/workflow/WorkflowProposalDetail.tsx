"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useWorkflowApi } from "@/components/workflow/WorkflowApiContext";
import { workflowErrorMessage } from "@/lib/workflowErrorMessage";
import {
  canCreateContract,
  canEditContract,
  canSubmitOrDecide,
} from "@/lib/workflowPermissions";

type Approval = {
  id: string;
  stepOrder: number;
  departmentKey: string;
  label: string | null;
  status: string;
  decidedByEmail: string | null;
  decidedByUserId: string | null;
};

type Contract = {
  id: string;
  title: string;
  status: string;
  body: string;
  templateKey?: string | null;
};

type ContractTemplateRow = {
  key: string;
  title: string;
  description: string;
  body: string;
};

type Proposal = {
  id: string;
  title: string;
  status: string;
  brief: string;
  rfpText: string | null;
  aiDraftSnapshot: string | null;
  aiDraftModel: string | null;
  approvals: Approval[];
  contracts: Contract[];
};

export function WorkflowProposalDetail({ proposalId }: { proposalId: string }) {
  const { fetchWf, authUser } = useWorkflowApi();
  const sp = useSearchParams();
  const qs = sp.toString();
  const tenant =
    sp.get("tenant")?.trim() ||
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ||
    "demo";

  const [p, setP] = useState<Proposal | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [contractTemplates, setContractTemplates] = useState<ContractTemplateRow[]>(
    [],
  );
  const [newContractTitle, setNewContractTitle] = useState("");
  const [newContractBody, setNewContractBody] = useState("");
  const [newContractTemplateKey, setNewContractTemplateKey] = useState("");

  const load = useCallback(async () => {
    setErr(null);
    const res = await fetchWf(`/v1/proposals/${proposalId}`, tenant);
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setErr(workflowErrorMessage(j.error, res.status));
      setP(null);
      return;
    }
    setP((await res.json()) as Proposal);
  }, [proposalId, tenant, fetchWf]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void (async () => {
      const res = await fetchWf(`/v1/contract-templates`, tenant);
      if (!res.ok) return;
      const j = (await res.json().catch(() => ({}))) as {
        templates?: ContractTemplateRow[];
      };
      setContractTemplates(j.templates ?? []);
    })();
  }, [tenant, fetchWf]);

  async function submitReview() {
    setBusy("submit");
    const res = await fetchWf(
      `/v1/proposals/${proposalId}/submit-for-review`,
      tenant,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" },
    );
    setBusy(null);
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setErr(workflowErrorMessage(j.error, res.status));
      return;
    }
    await load();
  }

  async function decide(approvalId: string, approved: boolean) {
    setBusy(approvalId);
    const res = await fetchWf(
      `/v1/proposals/${proposalId}/approvals/${approvalId}/decide`,
      tenant,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approved, comment: "" }),
      },
    );
    setBusy(null);
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setErr(workflowErrorMessage(j.error, res.status));
      return;
    }
    await load();
  }

  async function addContract(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = newContractTitle.trim();
    const body = newContractBody;
    if (!title || !body.trim()) return;
    setBusy("contract");
    const res = await fetchWf(`/v1/proposals/${proposalId}/contracts`, tenant, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        body,
        ...(newContractTemplateKey
          ? { template_key: newContractTemplateKey }
          : {}),
      }),
    });
    setBusy(null);
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setErr(workflowErrorMessage(j.error, res.status));
      return;
    }
    setNewContractTitle("");
    setNewContractBody("");
    setNewContractTemplateKey("");
    await load();
  }

  async function patchContract(contractId: string, body: string) {
    setBusy(contractId);
    const res = await fetchWf(`/v1/contracts/${contractId}`, tenant, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    });
    setBusy(null);
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setErr(workflowErrorMessage(j.error, res.status));
      return;
    }
    await load();
  }

  if (err && !p) {
    return (
      <p className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-red-200">
        {err}
      </p>
    );
  }
  if (!p) {
    return <p className="text-zinc-500">Loading…</p>;
  }

  const nextPending = p.approvals.find((a) => a.status === "PENDING");
  const userCanSubmitOrDecide = canSubmitOrDecide(authUser);
  const userCanEditContract = canEditContract(authUser);
  const userCanCreateContract = canCreateContract(authUser);

  return (
    <div className="space-y-8">
      <div>
        <Link
          href={`/workflow${qs ? `?${qs}` : ""}`}
          className="text-sm text-accent hover:underline"
        >
          ← Proposals
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-white">{p.title}</h1>
        <p className="mt-1 text-sm text-zinc-500">Status: {p.status}</p>
      </div>

      {err ? (
        <p className="rounded border border-red-900/40 bg-red-950/20 px-3 py-2 text-sm text-red-300">
          {err}
        </p>
      ) : null}

      <p className="rounded border border-surface-border bg-surface-muted/30 px-3 py-2 text-xs text-zinc-400">
        Acting as: {authUser ? `${authUser.email} (${authUser.role})` : "not authenticated"}
      </p>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-zinc-300">Brief</h2>
        <pre className="whitespace-pre-wrap rounded-lg border border-surface-border bg-surface-muted/40 p-4 text-sm text-zinc-300">
          {p.brief}
        </pre>
      </section>

      {p.aiDraftSnapshot ? (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-zinc-300">
            AI draft {p.aiDraftModel ? `(${p.aiDraftModel})` : ""}
          </h2>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border border-surface-border bg-surface-muted/40 p-4 text-sm text-zinc-300">
            {p.aiDraftSnapshot}
          </pre>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-zinc-300">Approvals</h2>
        {p.status === "DRAFT" && p.approvals.length === 0 ? (
          <button
            type="button"
            disabled={busy !== null || !userCanSubmitOrDecide}
            title={!userCanSubmitOrDecide ? "Requires APPROVER, MANAGER, or ADMIN role." : undefined}
            onClick={() => void submitReview()}
            className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dim disabled:opacity-50"
          >
            {busy === "submit" ? "Submitting…" : "Submit for review"}
          </button>
        ) : null}
        {!userCanSubmitOrDecide ? (
          <p className="text-xs text-amber-300">
            Submit/approve requires APPROVER, MANAGER, or ADMIN role.
          </p>
        ) : null}
        <ul className="space-y-2">
          {p.approvals.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border bg-surface-muted/40 px-4 py-3 text-sm"
            >
              <div>
                <span className="text-zinc-200">
                  {a.stepOrder}. {a.label ?? a.departmentKey}
                </span>
                <span className="ml-2 text-zinc-500">{a.status}</span>
                {a.decidedByEmail || a.decidedByUserId ? (
                  <p className="text-xs text-zinc-600">
                    By {a.decidedByEmail ?? "—"}
                    {a.decidedByUserId ? ` · user ${a.decidedByUserId.slice(0, 8)}…` : ""}
                  </p>
                ) : null}
              </div>
              {a.status === "PENDING" && a.id === nextPending?.id ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy !== null || !userCanSubmitOrDecide}
                    title={
                      !userCanSubmitOrDecide
                        ? "Requires APPROVER, MANAGER, or ADMIN role."
                        : undefined
                    }
                    onClick={() => void decide(a.id, true)}
                    className="rounded bg-green-700 px-3 py-1 text-xs text-white hover:bg-green-600 disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null || !userCanSubmitOrDecide}
                    title={
                      !userCanSubmitOrDecide
                        ? "Requires APPROVER, MANAGER, or ADMIN role."
                        : undefined
                    }
                    onClick={() => void decide(a.id, false)}
                    className="rounded bg-red-800 px-3 py-1 text-xs text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-zinc-300">Contracts</h2>
        <ul className="space-y-4">
          {p.contracts.map((c) => (
            <li key={c.id} className="rounded-lg border border-surface-border p-4">
              <p className="font-medium text-zinc-200">
                {c.title}{" "}
                <span className="text-xs font-normal text-zinc-500">({c.status})</span>
                {c.templateKey ? (
                  <span className="ml-2 text-xs font-normal text-zinc-600">
                    · template {c.templateKey}
                  </span>
                ) : null}
              </p>
              <textarea
                defaultValue={c.body}
                disabled={!userCanEditContract}
                title={!userCanEditContract ? "Requires MANAGER or ADMIN role." : undefined}
                className="mt-2 min-h-[120px] w-full rounded border border-surface-border bg-surface-muted/60 p-2 text-sm text-zinc-200"
                onBlur={(e) => {
                  if (e.target.value !== c.body) {
                    void patchContract(c.id, e.target.value);
                  }
                }}
              />
            </li>
          ))}
        </ul>
        {!userCanEditContract ? (
          <p className="text-xs text-amber-300">
            Contract updates require MANAGER or ADMIN role.
          </p>
        ) : null}
        <form onSubmit={(ev) => void addContract(ev)} className="space-y-2">
          <p className="text-xs text-zinc-500">Add contract</p>
          {contractTemplates.length > 0 ? (
            <div className="space-y-1">
              <label className="text-xs text-zinc-500" htmlFor="contract-template">
                Template (optional)
              </label>
              <select
                id="contract-template"
                value={newContractTemplateKey}
                onChange={(e) => {
                  const k = e.target.value;
                  setNewContractTemplateKey(k);
                  const row = contractTemplates.find((t) => t.key === k);
                  if (row) {
                    setNewContractTitle(row.title);
                    setNewContractBody(row.body);
                  }
                }}
                className="w-full rounded border border-surface-border bg-surface-muted/60 px-3 py-2 text-sm text-zinc-200"
              >
                <option value="">Custom — type title and body below</option>
                {contractTemplates.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.title}
                  </option>
                ))}
              </select>
              {newContractTemplateKey ? (
                <p className="text-xs text-zinc-600">
                  {
                    contractTemplates.find((x) => x.key === newContractTemplateKey)
                      ?.description
                  }
                </p>
              ) : null}
            </div>
          ) : null}
          <input
            value={newContractTitle}
            onChange={(e) => setNewContractTitle(e.target.value)}
            placeholder="Title"
            className="w-full rounded border border-surface-border bg-surface-muted/60 px-3 py-2 text-sm text-zinc-200"
          />
          <textarea
            value={newContractBody}
            onChange={(e) => setNewContractBody(e.target.value)}
            placeholder="Body (markdown or plain text)"
            className="min-h-[100px] w-full rounded border border-surface-border bg-surface-muted/60 px-3 py-2 text-sm text-zinc-200"
          />
          <button
            type="submit"
            disabled={busy !== null || !userCanCreateContract}
            title={!userCanCreateContract ? "Save dev auth email or sign in first." : undefined}
            className="rounded border border-surface-border px-4 py-2 text-sm hover:bg-surface-muted/80 disabled:opacity-50"
          >
            Create contract
          </button>
          {!userCanCreateContract ? (
            <p className="text-xs text-amber-300">
              Contract creation requires authenticated user.
            </p>
          ) : null}
        </form>
      </section>
    </div>
  );
}
