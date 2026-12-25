import type { Metadata } from "next";
import { Suspense } from "react";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";
import { AuthForm } from "../auth-form";
import { getAuthOptions } from "../auth-options";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "public.auth.metadataSignIn") };
}

export default async function SignInPage() {
  const options = await getAuthOptions();
  return (
    <Suspense>
      <AuthForm mode="sign-in" options={options} />
    </Suspense>
  );
}
