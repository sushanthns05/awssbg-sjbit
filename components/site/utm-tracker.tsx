"use client";

import { useEffect } from "react";
import { apiUrl } from "@/lib/utils";

/**
 * When a page is opened from one of our tagged links (e.g. the poster QR, ?utm_source=qr), reports the
 * source once per browser session so the admin overview can count visits. Nothing personal is sent.
 */
export function UtmTracker() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const source = params.get("utm_source");
    if (!source) return;
    const medium = params.get("utm_medium") ?? undefined;
    const key = `utm-tracked:${source}:${medium ?? ""}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* storage blocked: still count this visit */
    }
    fetch(apiUrl("/api/track"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source, medium }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);
  return null;
}
