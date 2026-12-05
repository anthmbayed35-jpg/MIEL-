"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ImageHealth } from "@/lib/image-health";
import { Card } from "./ui";

/**
 * The dashboard's "Image health" card. It asks /admin/api/image-health after the page has loaded (data-image-health = loading, then ok or broken), so the
 * scan of every picture never delays the dashboard itself.
 */
export function ImageHealthCard() {
  const [health, setHealth] = useState<ImageHealth | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/admin/api/image-health", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ImageHealth>) : Promise.reject(new Error("failed"))))
      .then((h) => live && setHealth(h))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, []);
  const state = failed ? "error" : !health ? "loading" : health.problems.length ? "broken" : "ok";
  return (
    <div data-image-health={state}>
      <Card className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[17px] text-fg" role="status">
            Image health:{" "}
            {state === "loading" ? (
              <span className="text-body">checking…</span>
            ) : state === "error" ? (
              <span className="text-[#FF8AA0]">could not be checked, reload the page</span>
            ) : health && health.problems.length === 0 ? (
              <span className="accent">all {health.checked} pictures resolve</span>
            ) : (
              <span className="text-[#FF8AA0]">{health?.problems.length} picture{health?.problems.length === 1 ? "" : "s"} cannot be loaded</span>
            )}
          </p>
          <Link href="/admin/media" className="pill-btn pill-glass">Media library</Link>
        </div>
        {health && health.problems.length > 0 && (
          <ul className="mt-3 space-y-2 text-[15px]">
            {health.problems.map((p, n) => (
              <li key={n} className="rounded-xl border border-white/10 p-3">
                <Link href={p.href} className="inline-flex min-h-12 items-center text-fg underline-offset-4 hover:underline">{p.area}: {p.label}</Link>
                <p className="mono mt-1 break-all !text-[16px] !leading-[1.4] !normal-case !text-body">{p.src || "(no address)"}</p>
                <p className="mt-1 text-body">{p.why}</p>
              </li>
            ))}
          </ul>
        )}
        {health && health.notes.length > 0 && (
          <p className="mt-3 text-[14px] text-muted">
            {health.notes.length} optional picture slot{health.notes.length === 1 ? " is" : "s are"} empty and use a fallback: {health.notes.map((n) => n.split(" ")[0]).join(", ")}.
          </p>
        )}
      </Card>
    </div>
  );
}
