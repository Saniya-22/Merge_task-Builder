import { WorkflowLayoutShell } from "@/components/workflow/WorkflowLayoutShell";
import { isWorkOSEnabled } from "@/lib/workosEnabled";

export default function WorkflowLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkflowLayoutShell workos={isWorkOSEnabled()}>{children}</WorkflowLayoutShell>
  );
}
