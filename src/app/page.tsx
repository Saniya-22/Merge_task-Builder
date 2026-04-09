import { headers } from "next/headers";
import Link from "next/link";
import { AuthNav } from "@/components/AuthNav";
import { AiDraftStubDemo } from "@/components/AiDraftStubDemo";
import { fetchTenantContext } from "@/lib/api";

export default async function Home() {
  const h = await headers();
  const tenantSlug = h.get("x-tenant-slug") ?? "demo";

  let context: Awaited<ReturnType<typeof fetchTenantContext>> | null = null;
  let error: string | null = null;

  try {
    context = await fetchTenantContext(tenantSlug);
  } catch (e) {
    error = e instanceof Error ? e.message : "Failed to load tenant context";
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-10 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-widest text-accent">
          MergeTasks · local demo
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-white">
          Welcome
        </h1>
        <p className="max-w-xl text-zinc-400">
          Review proposals with your team, attach contracts, and try AI-assisted drafts. Below
          is a quick AI test; use{" "}
          <Link
            href={`/workflow?tenant=${encodeURIComponent(tenantSlug)}`}
            className="text-accent hover:underline"
          >
            Proposals
          </Link>{" "}
          to create real records and approvals.
        </p>
        <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <Link
            href={`/workflow?tenant=${encodeURIComponent(tenantSlug)}`}
            className="text-sm font-medium text-accent hover:underline"
          >
            Go to proposals & approvals →
          </Link>
          <AuthNav tenantSlug={tenantSlug} />
        </div>
      </header>

      <section className="rounded-xl border border-surface-border bg-surface-muted/50 p-6">
        <h2 className="text-sm font-medium text-zinc-300">Workspace</h2>
        <p className="mt-1 font-mono text-sm text-accent">{tenantSlug}</p>
        <p className="mt-3 text-xs text-zinc-500">
          Each customer org has its own workspace. On localhost you can switch by adding{" "}
          <code className="rounded bg-surface px-1 py-0.5 text-zinc-300">
            ?tenant=another-slug
          </code>{" "}
          to the URL (the slug must exist in the database).
        </p>
      </section>

      {error ? (
        <section className="rounded-xl border border-red-900/50 bg-red-950/30 p-6 text-red-200">
          <h2 className="text-sm font-medium">
            {error === "tenant_not_found"
              ? "Workspace not in database"
              : "API unavailable"}
          </h2>
          <p className="mt-2 text-sm">
            {error === "tenant_not_found" ? (
              <>
                There is no tenant with slug{" "}
                <code className="rounded bg-black/30 px-1">{tenantSlug}</code>. The API is
                running, but Postgres has no matching row (empty DB or after a reset).
              </>
            ) : (
              error
            )}
          </p>
          <p className="mt-3 text-xs text-red-300/80">
            {error === "tenant_not_found" ? (
              <>
                From the repo root, with Docker Postgres up:{" "}
                <code className="rounded bg-black/30 px-1">npm run db:seed</code>
                {" — or "}
                <code className="rounded bg-black/30 px-1">npm run db:reset</code> if you
                had migration drift. Then refresh this page.
              </>
            ) : (
              <>
                Start the stack from the repo root with{" "}
                <code className="rounded bg-black/30 px-1">npm run dev</code> (API on{" "}
                <code className="rounded bg-black/30 px-1">:4000</code>). Use Docker for
                Postgres, Redis, and the AI service (
                <code className="rounded bg-black/30 px-1">ai-graph</code> — default host
                port <code className="rounded bg-black/30 px-1">8088</code>). Set{" "}
                <code className="rounded bg-black/30 px-1">NEXT_PUBLIC_API_URL</code> if
                your API is not on <code className="rounded bg-black/30 px-1">:4000</code>.
              </>
            )}
          </p>
        </section>
      ) : context ? (
        <section className="space-y-4 rounded-xl border border-surface-border bg-surface-muted/50 p-6">
          <div>
            <h2 className="text-sm font-medium text-zinc-300">
              {context.tenant.name}
            </h2>
            <p className="text-xs text-zinc-500">{context.tenant.id}</p>
          </div>
          <div>
            <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500">
              People in this workspace
            </h3>
            <ul className="mt-2 space-y-2 text-sm text-zinc-300">
              {context.users.map((u) => (
                <li
                  key={u.id}
                  className="flex justify-between gap-4 rounded-lg bg-surface/80 px-3 py-2"
                >
                  <span>{u.email}</span>
                  <span className="text-zinc-500">{u.name ?? "—"}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {!error && context ? (
        <AiDraftStubDemo tenantSlug={tenantSlug} />
      ) : null}

      <footer className="border-t border-surface-border pt-8 text-xs text-zinc-600">
        Backlog: payments, file storage, more integrations — see{" "}
        <code className="text-zinc-500">STATUS.md</code> in the repo.
      </footer>
    </main>
  );
}
