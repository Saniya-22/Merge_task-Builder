"use client";

import { useEffect, useState } from "react";

/** Subscribes to `GET /v1/events/stream` (SSE) — placeholder for future in-app notifications. */
export function WorkflowEventStream() {
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    const tenant =
      new URLSearchParams(window.location.search).get("tenant") ||
      process.env.NEXT_PUBLIC_DEFAULT_TENANT_SLUG ||
      "demo";
    const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
    const es = new EventSource(
      `${base}/v1/events/stream?tenant=${encodeURIComponent(tenant)}`,
    );
    es.addEventListener("hello", () => {
      setLine("In-app notifications: SSE stream connected (heartbeats only for now).");
    });
    es.addEventListener("error", () => {
      setLine((prev) =>
        prev?.includes("connected")
          ? prev
          : "In-app notifications: event stream unavailable (is the API running?).",
      );
    });
    return () => {
      es.close();
    };
  }, []);

  if (!line) return null;
  return <p className="mb-4 text-xs text-zinc-600">{line}</p>;
}
