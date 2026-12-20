import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyEmailView } from "./verify-email-view";
import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> { return { title: translate(await getRequestLocale(), "public.auth.metadataVerify") }; }

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailView />
    </Suspense>
  );
}
