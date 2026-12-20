import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "../auth-form";
import { getAuthOptions } from "../auth-options";
import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> { return { title: translate(await getRequestLocale(), "public.auth.metadataSignIn") }; }

export default async function SignInPage() {
  const options = await getAuthOptions();
  return (
    <Suspense>
      <AuthForm mode="sign-in" options={options} />
    </Suspense>
  );
}
