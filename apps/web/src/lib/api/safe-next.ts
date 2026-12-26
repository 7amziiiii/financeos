const HERE = "http://this.site";

/**
 * A same-site path to continue to after signing in; anything else becomes "/".
 * The value is parsed the way a browser reads it, because browsers drop tabs
 * and line breaks from an address: "/<tab>/evil.example" is another site.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/";
  try {
    const url = new URL(next, HERE);
    const path = url.pathname + url.search + url.hash;
    return url.origin === HERE && !path.startsWith("//") ? path : "/";
  } catch {
    return "/";
  }
}
