import "server-only";
import { cookies } from "next/headers";
import { getLocale, LOCALE_COOKIE } from "./i18n";

export async function getRequestLocale() {
  const cookieStore = await cookies();
  return getLocale(cookieStore.get(LOCALE_COOKIE)?.value);
}
