import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientApi } from "./client";
import { openWorkspace } from "./open-workspace";
import { claimWorkspaceCookie, showWorkspace } from "./workspace";

const requests: Array<{ url: string; headers: Record<string, string> }> = [];
const page = { cookie: "ew_ws=workspace-b; theme=dark", focused: true, hasFocus: () => page.focused, documentElement: { lang: "en" } };
const assign = vi.fn();
const reload = vi.fn();
const listeners = new Map<string, (event: { persisted: boolean }) => void>();

beforeEach(() => {
  requests.length = 0;
  Object.assign(page, { cookie: "ew_ws=workspace-b; theme=dark", focused: true });
  assign.mockReset();
  reload.mockReset();
  listeners.clear();
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", {
    location: { protocol: "https:", assign, reload },
    addEventListener: (type: string, listener: (event: { persisted: boolean }) => void) => listeners.set(type, listener),
  });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    requests.push({ url, headers: { ...(init.headers as Record<string, string>) } });
    return new Response("{}");
  });
});
afterEach(() => {
  // Closes whatever workspace the test left open.
  showWorkspace("none")();
  vi.unstubAllGlobals();
});

describe("a tab left open on one workspace", () => {
  it("names the workspace on screen with every request, whatever another tab opened", async () => {
    showWorkspace("workspace-a");
    await clientApi("/workspaces/current", { method: "PATCH", body: { name: "A" } });
    await clientApi("/files", { method: "POST", body: new FormData() });
    await clientApi("/accounts");
    expect(requests.map((request) => request.headers["x-workspace-id"])).toEqual(["workspace-a", "workspace-a", "workspace-a"]);
    expect(requests[0]?.headers["content-type"]).toBe("application/json");
    expect(requests[1]?.headers).not.toHaveProperty("content-type");
  });

  it("names none outside the app, and a page that closes does not clear the next one's", async () => {
    await clientApi("/me");
    const close = showWorkspace("workspace-a");
    showWorkspace("workspace-b");
    close();
    await clientApi("/accounts");
    expect(requests.map((request) => request.headers["x-workspace-id"])).toEqual([undefined, "workspace-b"]);
  });

  it("opens its next page from the same workspace once it is in use again", () => {
    showWorkspace("workspace-a");
    page.focused = false;
    claimWorkspaceCookie();
    expect(page.cookie).toContain("ew_ws=workspace-b");
    page.focused = true;
    claimWorkspaceCookie();
    expect(page.cookie).toMatch(/^ew_ws=workspace-a; path=\/; .*samesite=lax; secure$/);
  });

  it("switches with a full page load and stops claiming the old workspace", async () => {
    showWorkspace("workspace-a");
    await openWorkspace("workspace-b");
    expect(assign).toHaveBeenCalledWith("/");
    claimWorkspaceCookie();
    expect(page.cookie).toContain("ew_ws=workspace-b");
  });

  it("still speaks for the workspace on screen until the next page replaces it", async () => {
    showWorkspace("workspace-a");
    await openWorkspace("workspace-b");
    await clientApi("/workspaces/current", { method: "PATCH", body: { name: "A" } });
    expect(requests.at(-1)?.headers["x-workspace-id"]).toBe("workspace-a");
  });

  it("loads again when Back brings the old page back as it was left", async () => {
    showWorkspace("workspace-a");
    await openWorkspace("workspace-b");
    listeners.get("pageshow")?.({ persisted: false });
    expect(reload).not.toHaveBeenCalled();
    listeners.get("pageshow")?.({ persisted: true });
    expect(reload).toHaveBeenCalledOnce();
  });
});
