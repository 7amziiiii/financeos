import type { Metadata } from "next";
import { Suspense } from "react";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";
import { TwoFactorForm } from "./two-factor-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "public.auth.metadataTwoFactor") };
}

export default function TwoFactorPage() {
  return (
    <Suspense>
      <TwoFactorForm />
    </Suspense>
  );
}
