import type { Metadata } from "next";
import { Suspense } from "react";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";
import { ResetPasswordForm } from "./reset-password-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "public.auth.metadataReset") };
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
