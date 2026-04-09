"use client";

import Link from "next/link";
import { Suspense } from "react";
import {
  DefaultWorkflowApiProvider,
  WorkOSWorkflowApiProvider,
} from "@/components/workflow/WorkflowApiContext";
import { DevAuthBar } from "@/components/workflow/DevAuthBar";
import { WorkflowEventStream } from "@/components/workflow/WorkflowEventStream";

export function WorkflowLayoutShell({
  workos,
  children,
}: {
  workos: boolean;
  children: React.ReactNode;
}) {
  const Api = workos ? WorkOSWorkflowApiProvider : DefaultWorkflowApiProvider;

  return (
    <div className="min-h-screen bg-surface px-4 py-6">
      <nav className="mx-auto mb-4 flex max-w-4xl items-center justify-between text-sm">
        <Link href="/" className="text-accent hover:underline">
          Home
        </Link>
        <Link href="/workflow" className="text-zinc-400 hover:text-white">
          Workflow
        </Link>
      </nav>
      <Suspense fallback={<div className="mx-auto mb-6 max-w-4xl text-sm text-zinc-500">Loading workflow auth…</div>}>
        <DevAuthBar workosEnabled={workos} />
      </Suspense>
      <Api>
        <WorkflowEventStream />
        <div className="mx-auto max-w-4xl">{children}</div>
      </Api>
    </div>
  );
}
