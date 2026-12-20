import { Suspense } from "react";
import { SettingsPage } from "@/components/settings/settings-page";
import { WorkspaceSettings } from "@/components/settings/workspace-settings";
import type { TeamInvitation, TeamMember } from "@/components/teams/shared";
import { api } from "@/lib/api/server";
import type { CurrentWorkspace } from "@/lib/api/types";
import { getRequestLocale } from "@/lib/locale-server";
import { translate, type MessageKey } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "settings.pages.workspace.title") };
}

export default async function Page() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const [members, workspace] = await Promise.all([api<TeamMember[]>("/workspaces/current/members"), api<CurrentWorkspace>("/workspaces/current")]);
  // Invitations carry addresses and links: only owners and admins see them.
  const canManage = workspace.role === "owner" || workspace.role === "admin";
  const invitations = canManage ? await api<TeamInvitation[]>("/workspaces/current/invitations") : null;
  return (
    <SettingsPage
      title={t("settings.pages.workspace.title")}
      description={t("settings.pages.workspace.description")}
    >
      <Suspense>
        <WorkspaceSettings members={members} invitations={invitations} />
      </Suspense>
    </SettingsPage>
  );
}
