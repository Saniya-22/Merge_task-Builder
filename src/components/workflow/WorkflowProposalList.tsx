"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CreateProposalForm } from "@/components/workflow/CreateProposalForm";
import { useWorkflowApi } from "@/components/workflow/WorkflowApiContext";
import { workflowErrorMessage } from "@/lib/workflowErrorMessage";

type Item = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  _count: { approvals: number; contracts: number };
};

export function WorkflowProposalList() {
  const { fetchWf, authUser, refreshAuth } = useWorkflowApi();
  const sp = useSearchParams();
  const tenant =
    sp.get("tenant")?.trim() ||
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ||
    "demo";
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [listVersion, setListVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setErr(null);
    void (async () => {
      const res = await fetchWf(`/v1/proposals?limit=50`, tenant);
      if (cancelled) return;
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setErr(workflowErrorMessage(j.error, res.status));
        setItems(null);
        return;
      }
      const data = (await res.json()) as { items: Item[] };
      setItems(data.items);
    })();
    return () => {
      cancelled = true;
    };
  }, [tenant, fetchWf, listVersion]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth, tenant]);

  if (err) {
    return (
      <p className="rounded-lg border border-red-900/50 bg-red-950/30 p-4 text-red-200">
        {err}
      </p>
    );
  }
  if (!items) {
    return <p className="text-zinc-500">Loading proposals…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-white">Proposals</h1>
          <p className="text-sm text-zinc-500">
            Estimates and deals your team reviews step by step (ops → legal → finance).
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 text-xs sm:items-end">
          <span className="text-zinc-500">Workspace: {tenant}</span>
          <span className="rounded border border-surface-border bg-surface-muted/50 px-2 py-0.5 text-zinc-400">
            Role: {authUser ? authUser.role : "not authenticated"}
          </span>
        </div>
      </div>

      <CreateProposalForm
        tenant={tenant}
        onCreated={() => setListVersion((v) => v + 1)}
      />

      <div>
        <h2 className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          All proposals
        </h2>
        <ul className="mt-2 space-y-2">
        {items.length === 0 ? (
          <li className="text-zinc-500">No proposals yet — create one above.</li>
        ) : (
          items.map((p) => (
            <li key={p.id}>
              <Link
                href={`/workflow/proposals/${p.id}${sp.toString() ? `?${sp.toString()}` : ""}`}
                className="flex items-center justify-between rounded-lg border border-surface-border bg-surface-muted/50 px-4 py-3 hover:border-accent/40"
              >
                <span className="font-medium text-zinc-100">{p.title}</span>
                <span className="text-xs text-zinc-500">
                  {p.status} · {p._count.approvals} approvals · {p._count.contracts}{" "}
                  contracts
                </span>
              </Link>
            </li>
          ))
        )}
        </ul>
      </div>
    </div>
  );
}
