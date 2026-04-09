"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { wfFetch } from "@/lib/wfClient";

export function DevAuthBar({ workosEnabled = false }: { workosEnabled?: boolean }) {
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState(false);
  const [authInfo, setAuthInfo] = useState<{
    email: string;
    role: string;
  } | null>(null);
  const sp = useSearchParams();
  const tenant =
    sp.get("tenant")?.trim() ||
    process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ||
    "demo";

  async function loadAuth() {
    const res = await wfFetch("/v1/auth/me", tenant);
    if (!res.ok) return;
    const j = (await res.json().catch(() => ({}))) as {
      user?: { email?: string; role?: string } | null;
    };
    if (j.user?.email && j.user?.role) {
      setAuthInfo({ email: j.user.email, role: j.user.role });
    } else {
      setAuthInfo(null);
    }
  }

  useEffect(() => {
    setEmail(sessionStorage.getItem("mt_dev_auth_email") ?? "");
    void loadAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant]);

  return (
    <div className="mx-auto mb-6 max-w-4xl rounded-lg border border-amber-900/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-100/90">
      <p className="font-medium text-amber-200">Who is clicking Approve? (dev only)</p>
      <p className="mt-1 text-xs text-amber-200/70">
        {workosEnabled ? (
          <>
            You&apos;re using WorkOS: approvals use your signed-in account. Use the email
            field below only if you also set{" "}
            <code className="rounded bg-black/30 px-1">AUTH_DEV_HEADERS=true</code> and
            you&apos;re not signed in.
          </>
        ) : (
          <>
            For local testing, set{" "}
            <code className="rounded bg-black/30 px-1">AUTH_DEV_HEADERS=true</code> on the
            API and type an email that exists in this workspace (e.g.{" "}
            <code className="rounded bg-black/30 px-1">poc@demo.local</code>). With WorkOS,
            sign in from the home page instead.
          </>
        )}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setSaved(false);
          }}
          placeholder="poc@demo.local"
          className="min-w-[220px] flex-1 rounded border border-surface-border bg-surface-muted/80 px-3 py-1.5 text-zinc-100 placeholder:text-zinc-600"
        />
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem("mt_dev_auth_email", email.trim());
            window.dispatchEvent(new Event("mt-dev-auth-changed"));
            setSaved(true);
            void loadAuth();
          }}
          className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-white hover:bg-accent-dim"
        >
          Save
        </button>
        {saved ? (
          <span className="text-xs text-green-400">Saved for this tab</span>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-amber-200/80">
        Active identity:{" "}
        {authInfo ? (
          <>
            <code className="rounded bg-black/30 px-1">{authInfo.email}</code> (
            <code className="rounded bg-black/30 px-1">{authInfo.role}</code>)
          </>
        ) : (
          "not authenticated for workflow actions yet"
        )}
      </p>
    </div>
  );
}
