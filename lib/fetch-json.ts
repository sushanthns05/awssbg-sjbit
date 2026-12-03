/**
 * POSTs JSON to the backend. Calls `onSlow` if the server takes more than 4 s (the free Render plan
 * sleeps when idle and can take up to a minute to wake). Never throws: network failures come back as
 * `{ ok: false, body: { error } }`.
 */
export async function postJson(url: string, data: unknown, onSlow?: (slow: boolean) => void) {
  const slow = onSlow ? setTimeout(() => onSlow(true), 4000) : undefined;
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: { error: "Could not reach the server. Check your connection and try again in a minute." } as Record<string, unknown> };
  } finally {
    clearTimeout(slow);
    onSlow?.(false);
  }
}
