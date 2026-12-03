import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function siteUrl(path = "") {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/**
 * Base URL of the API/backend. Empty means "same origin" (the full app on one server). When the
 * public site is a static export on Firebase, NEXT_PUBLIC_API_BASE points at the Render backend.
 */
export function apiUrl(path = "") {
  const base = (process.env.NEXT_PUBLIC_API_BASE ?? "").replace(/\/$/, "");
  return `${base}${path}`;
}

/** Absolute API URL (for emails and calendar files), falling back to the site URL. */
export function absoluteApiUrl(path = "") {
  return process.env.NEXT_PUBLIC_API_BASE ? apiUrl(path) : siteUrl(path);
}
