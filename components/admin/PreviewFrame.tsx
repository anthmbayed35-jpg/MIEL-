"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** A real iframe of the chosen width, so the storefront's viewport-based CSS behaves exactly as on that device. Styles are copied from this page. */
export function PreviewFrame({ width, height, scale, children, label }: { width: number; height: number; scale: number; children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const d = ref.current?.contentDocument;
    if (!d) return;
    d.open();
    d.write("<!doctype html><html><head><meta name='viewport' content='width=device-width'></head><body></body></html>");
    d.close();
    document.querySelectorAll("link[rel=stylesheet], style").forEach((n) => d.head.appendChild(n.cloneNode(true)));
    d.documentElement.className = document.documentElement.className;
    d.body.className = document.body.className;
    d.body.style.margin = "0";
    d.documentElement.style.setProperty("--pv-h", `${height}px`);
    setBody(d.body);
  }, [height]);
  return (
    <div style={{ width: width * scale, height: height * scale }} className="overflow-hidden rounded-2xl border border-white/10">
      <iframe ref={ref} title={label} style={{ width, height, border: 0, transform: `scale(${scale})`, transformOrigin: "top left" }} />
      {body && createPortal(children, body)}
    </div>
  );
}
