import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { CurrentWorkspace, Me } from "@/lib/api/types";

const order: string[] = [];
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/lib/api/client", () => ({ clientApi: async () => ({}) }));
vi.mock("@/lib/api/workspace", () => ({ claimWorkspaceCookie: () => undefined, showWorkspace: () => () => undefined }));
vi.mock("@/lib/auth-client", () => ({ authClient: {} }));
vi.mock("@/lib/format", () => ({ formatMoney: () => "" }));
vi.mock("@/lib/use-api", () => ({ invalidateApiCache: () => order.push("lists cleared") }));
vi.mock("@/lib/locale-context", () => ({ useLocale: () => ({ locale: "en", setLocale: () => undefined }) }));

const { AppProvider } = await import("./app-context");

it("forgets the lists of the previous workspace before a form of the next one reads them", () => {
  const Form = () => {
    order.push("form opened");
    return null;
  };
  const me = { preferences: {} } as Me;
  const workspace = { id: "workspace-b", kind: "personal", role: "owner", baseCurrency: "ILS" } as CurrentWorkspace;
  const shell = { me, workspace, children: createElement(Form) };
  renderToStaticMarkup(createElement(AppProvider, shell));
  expect(order).toEqual(["lists cleared", "form opened"]);
});
