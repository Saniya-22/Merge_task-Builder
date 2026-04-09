import { Suspense } from "react";
import { WorkflowProposalList } from "@/components/workflow/WorkflowProposalList";

export default function WorkflowPage() {
  return (
    <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
      <WorkflowProposalList />
    </Suspense>
  );
}
