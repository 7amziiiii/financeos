import type { Metadata } from "next";
import { Suspense } from "react";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";
import { VerifyEmailView } from "./verify-email-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "public.auth.metadataVerify") };
}

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailView />
    </Suspense>
  );
}
