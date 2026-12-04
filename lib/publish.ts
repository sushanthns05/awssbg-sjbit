/**
 * Asks GitHub Actions to rebuild the public site (.github/workflows/publish-site.yml) after an admin save,
 * so changes reach awssbg-sjbit.web.app in a few minutes without anyone running a deploy.
 *
 * Needs GITHUB_DEPLOY_TOKEN on Render: a fine-grained GitHub token for this repository with
 * "Actions: Read and write". Without it, the workflow's 10-minute check still picks changes up.
 * Saves made within a short window are combined into one request; the workflow itself skips the
 * rebuild when the public content didn't change (e.g. after approving a registration).
 */
const DEBOUNCE_MS = 15_000;
let timer: ReturnType<typeof setTimeout> | null = null;

export function publishConfigured() {
  return Boolean(process.env.GITHUB_DEPLOY_TOKEN?.trim());
}

export function requestSitePublish() {
  if (!publishConfigured() || process.env.NODE_ENV === "test") return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void dispatch();
  }, DEBOUNCE_MS);
  timer.unref?.();
}

async function dispatch() {
  const repo = process.env.GITHUB_REPO?.trim() || "sushanthns05/awssbg-sjbit";
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/publish-site.yml/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_DEPLOY_TOKEN!.trim()}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "awssbg-sjbit-admin",
      },
      body: JSON.stringify({ ref: "main" }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.error(`Site publish request failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    else console.info("Site publish requested");
  } catch (e) {
    console.error("Site publish request failed:", e);
  }
}
