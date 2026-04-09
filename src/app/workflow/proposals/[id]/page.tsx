import { Suspense } from "react";
import { WorkflowProposalDetail } from "@/components/workflow/WorkflowProposalDetail";

export default function ProposalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
      <ProposalDetailInner params={params} />
    </Suspense>
  );
}

async function ProposalDetailInner({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <WorkflowProposalDetail proposalId={id} />;
}
