import type { Metadata } from "next";
import { Suspense } from "react";
import { TwoFactorForm } from "./two-factor-form";
import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> { return { title: translate(await getRequestLocale(), "public.auth.metadataTwoFactor") }; }

export default function TwoFactorPage() {
  return (
    <Suspense>
      <TwoFactorForm />
    </Suspense>
  );
}
