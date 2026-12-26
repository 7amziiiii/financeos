"use client";

import { invalidateApiCache } from "../use-api";
import { clientApi } from "./client";
import { leaveWorkspace } from "./workspace";

/**
 * A full page load, after switching workspace or signing out: open forms and
 * the lists they keep belong to what was on screen before.
 */
export function reloadInto(path: string) {
  leaveWorkspace();
  invalidateApiCache();
  // Back can bring this page back exactly as it was left: still the old workspace, or the signed-out person's.
  window.addEventListener("pageshow", (event) => event.persisted && window.location.reload());
  window.location.assign(path);
}

/** Switches to another workspace and opens a page of it. */
export async function openWorkspace(workspaceId: string, path = "/") {
  await clientApi("/me/active-workspace", { method: "POST", body: { workspaceId } });
  reloadInto(path);
}
