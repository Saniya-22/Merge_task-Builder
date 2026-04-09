"use client";

import { useState, type FormEvent } from "react";
import { canCreateProposal } from "@/lib/workflowPermissions";
import { workflowErrorMessage } from "@/lib/workflowErrorMessage";
import { useWorkflowApi } from "@/components/workflow/WorkflowApiContext";

export function CreateProposalForm({
  tenant,
  onCreated,
}: {
  tenant: string;
  onCreated: () => void;
}) {
  const { fetchWf, authUser } = useWorkflowApi();
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canCreateProposal(authUser)) {
      setErr("Authentication required. Save dev email or sign in first.");
      return;
    }
    const t = title.trim();
    const b = brief.trim();
    if (!t || !b) {
      setErr("Title and description are required.");
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const res = await fetchWf(`/v1/proposals`, tenant, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: t, brief: b }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErr(workflowErrorMessage(j.error, res.status));
        return;
      }
      setTitle("");
      setBrief("");
      onCreated();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(ev) => void submit(ev)}
      className="rounded-xl border border-surface-border bg-surface-muted/40 p-4 space-y-3"
    >
      <div>
        <h2 className="text-sm font-medium text-zinc-200">New proposal</h2>
        <p className="mt-1 text-xs text-zinc-500">
          Add a title and short description. You can submit it for approval after you open it.
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          Acting as: {authUser ? `${authUser.email} (${authUser.role})` : "not authenticated"}
        </p>
      </div>
      {err ? (
        <p className="text-sm text-red-300">{err}</p>
      ) : null}
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title (e.g. Q3 client gifts)"
        disabled={busy}
        className="w-full rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600"
      />
      <textarea
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        placeholder="What does the client need? Budget, timeline, products…"
        disabled={busy}
        rows={3}
        className="w-full resize-y rounded-lg border border-surface-border bg-surface px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600"
      />
      <button
        type="submit"
        disabled={busy || !canCreateProposal(authUser)}
        title={!canCreateProposal(authUser) ? "Save dev auth email or sign in first." : undefined}
        className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dim disabled:opacity-50"
      >
        {busy ? "Creating…" : "Create proposal"}
      </button>
    </form>
  );
}
