"use client";

import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { wfFetch } from "@/lib/wfClient";
import {
  parseWorkflowAuthUser,
  type WorkflowAuthUser,
} from "@/lib/workflowPermissions";

export type WorkflowFetchFn = (
  path: string,
  tenantSlug: string,
  init?: RequestInit,
) => Promise<Response>;

const WorkflowApiContext = createContext<{
  fetchWf: WorkflowFetchFn;
  authUser: WorkflowAuthUser | null;
  refreshAuth: () => Promise<void>;
}>({
  fetchWf: wfFetch,
  authUser: null,
  refreshAuth: async () => {},
});

function useWorkflowAuthState(fetcher: WorkflowFetchFn) {
  const [authUser, setAuthUser] = useState<WorkflowAuthUser | null>(null);

  const refreshAuth = useCallback(async () => {
    const tenant =
      (typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("tenant")
        : null) ||
      process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ||
      "demo";
    const res = await fetcher("/v1/auth/me", tenant);
    if (!res.ok) {
      setAuthUser(null);
      return;
    }
    const j = (await res.json().catch(() => ({}))) as {
      user?: { email?: string; role?: string } | null;
    };
    setAuthUser(parseWorkflowAuthUser(j.user));
  }, [fetcher]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onDevAuthChanged = () => {
      void refreshAuth();
    };
    window.addEventListener("mt-dev-auth-changed", onDevAuthChanged);
    window.addEventListener("storage", onDevAuthChanged);
    return () => {
      window.removeEventListener("mt-dev-auth-changed", onDevAuthChanged);
      window.removeEventListener("storage", onDevAuthChanged);
    };
  }, [refreshAuth]);

  return { authUser, refreshAuth };
}

export function DefaultWorkflowApiProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { authUser, refreshAuth } = useWorkflowAuthState(wfFetch);
  const value = useMemo(
    () => ({ fetchWf: wfFetch, authUser, refreshAuth }),
    [authUser, refreshAuth],
  );
  return (
    <WorkflowApiContext.Provider value={value}>
      {children}
    </WorkflowApiContext.Provider>
  );
}

export function WorkOSWorkflowApiProvider({ children }: { children: ReactNode }) {
  const { getAccessToken } = useAccessToken();

  const fetchWf = useCallback<WorkflowFetchFn>(
    async (path, tenantSlug, init) => {
      const token = await getAccessToken();
      return wfFetch(path, tenantSlug, init, {
        bearerToken: token ?? undefined,
      });
    },
    [getAccessToken],
  );

  const { authUser, refreshAuth } = useWorkflowAuthState(fetchWf);
  const value = useMemo(
    () => ({ fetchWf, authUser, refreshAuth }),
    [fetchWf, authUser, refreshAuth],
  );

  return (
    <WorkflowApiContext.Provider value={value}>
      {children}
    </WorkflowApiContext.Provider>
  );
}

export function useWorkflowApi() {
  return useContext(WorkflowApiContext);
}
