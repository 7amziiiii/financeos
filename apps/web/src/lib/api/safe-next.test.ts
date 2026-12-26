import { describe, expect, it } from "vitest";
import { proxy } from "../../proxy";
import { safeNext } from "./safe-next";

describe("where to go after signing in", () => {
  it("keeps pages of this site", () => {
    for (const path of ["/", "/invite?token=abc", "/settings/profile#email", "/transactions?q=a%2Fb&page=2"]) expect(safeNext(path)).toBe(path);
  });

  const outside = [
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "\t//evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t\\evil.example",
    "/.//evil.example",
    "/x/..//evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "",
    null,
  ];
  it.each(outside)("sends %j home", (next) => {
    expect(safeNext(next)).toBe("/");
  });

  it("is what the proxy uses for someone already signed in", async () => {
    const { NextRequest } = await import("next/server");
    const locationFor = (next: string) => {
      const request = new NextRequest(`http://app.test/sign-in?next=${encodeURIComponent(next)}`, { headers: { cookie: "ew.session_token=x" } });
      return proxy(request).headers.get("location");
    };
    expect(locationFor("/\t/evil.example")).toBe("http://app.test/");
    expect(locationFor("/invite?token=abc")).toBe("http://app.test/invite?token=abc");
  });
});
