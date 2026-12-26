/**
 * The workspace this tab is showing. The `ew_ws` cookie is shared by every
 * tab, so another tab can point it at a different workspace: requests name
 * theirs in a header, and the API refuses rather than use another one.
 */
const WORKSPACE_HEADER = "x-workspace-id";
const WORKSPACE_COOKIE = "ew_ws";
const YEAR_SECONDS = 60 * 60 * 24 * 365;

let shown: string | null = null;
/** This tab is loading another workspace, which the cookie already names. */
let leaving = false;

/** Called by the app shell when a workspace is on screen; returns the undo. */
export function showWorkspace(id: string): () => void {
  shown = id;
  leaving = false;
  return () => {
    if (shown === id) shown = null;
  };
}

/**
 * This tab is about to load another workspace: leave the cookie alone. Its
 * requests still name the old one, which stays on screen until the next page
 * replaces it; without the name they would land in the workspace being opened.
 */
export function leaveWorkspace() {
  leaving = true;
}

export function workspaceHeaders(): Record<string, string> {
  return shown ? { [WORKSPACE_HEADER]: shown } : {};
}

/**
 * Points the shared cookie back at the workspace on screen when this tab is
 * the one in use, so the next page it opens is from the same workspace.
 */
export function claimWorkspaceCookie() {
  if (!shown || leaving || !document.hasFocus()) return;
  const current = `${WORKSPACE_COOKIE}=${shown}`;
  if (document.cookie.split(/;\s*/).includes(current)) return;
  // biome-ignore lint/suspicious/noDocumentCookie: must be set before the click that gave this tab focus is handled; the Cookie Store API is asynchronous.
  document.cookie = `${current}; path=/; max-age=${YEAR_SECONDS}; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`;
}
