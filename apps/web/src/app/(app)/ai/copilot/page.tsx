import { getRequestLocale } from "@/lib/locale-server";
import { translate } from "@/lib/i18n";
import { PageShell } from "@/components/app/page-shell";
import { CopilotView } from "@/components/copilot/copilot-view";
import type { CopilotThreadDetail, CopilotThreadList } from "@/components/copilot/types";
import { api, apiOrNull } from "@/lib/api/server";

export async function generateMetadata() {
  return { title: translate(await getRequestLocale(), "routes.copilot") };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CopilotPage({ searchParams }: { searchParams: Promise<{ thread?: string; q?: string }> }) {
  const locale = await getRequestLocale();
  const { thread, q } = await searchParams;
  const [list, current] = await Promise.all([
    api<CopilotThreadList>("/copilot/threads"),
    thread && UUID.test(thread) ? apiOrNull<CopilotThreadDetail>(`/copilot/threads/${thread}`) : Promise.resolve(null),
  ]);
  return (
    <PageShell title={translate(locale, "routes.copilot")} width="wide">
      <CopilotView key={current?.thread.id ?? `new:${q ?? ""}`} list={list} current={current} initialQuestion={current ? undefined : q?.slice(0, 2000)} />
    </PageShell>
  );
}
