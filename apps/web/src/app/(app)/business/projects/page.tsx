import type { Metadata } from "next";
import { PageShell } from "@/components/app/page-shell";
import { presetFrom } from "@/components/business/presets";
import { NewProjectButton, ProjectsView } from "@/components/business/projects";
import { api } from "@/lib/api/server";
import type { ProjectOverview } from "@/lib/api/types/business";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: translate(await getRequestLocale(), "routes.projects") };
}

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ preset?: string }> }) {
  const locale = await getRequestLocale();
  const { preset: raw } = await searchParams;
  const preset = presetFrom(raw, "all_time");
  const overview = await api<ProjectOverview>("/projects/finance", {
    query: { preset },
  });
  return (
    <PageShell
      title={translate(locale, "routes.projects")}
      crumbs={[{ label: translate(locale, "routes.business") }]}
      actions={<NewProjectButton />}
      width="wide"
    >
      <ProjectsView overview={overview} preset={preset} />
    </PageShell>
  );
}
