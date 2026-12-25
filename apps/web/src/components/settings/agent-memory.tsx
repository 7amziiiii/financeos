"use client";

import type { AgentMemoryItem } from "@financeos/core";
import { latinDigitsLocale } from "@financeos/core";
import { Brain, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Section } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { clientApi, errorMessage } from "@/lib/api/client";
import { timeAgo } from "@/lib/format";
import { isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";

/**
 * What the copilot remembers for this workspace: short notes the user gave it
 * ("my salary lands in BRAC on the 5th"), shown to it in every conversation
 * and to MCP agents through get_setup. Add, read and remove them here.
 */
export function AgentMemorySettings({ items }: { items: AgentMemoryItem[] }) {
  const { locale, t } = useLocale();
  const router = useRouter();
  const { canWrite, dateLocale } = useApp();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (text.trim().length < 2) return;
    setSaving(true);
    try {
      const result = await clientApi<{ duplicate: boolean }>("/copilot/memory", { method: "POST", body: { text: text.trim() } });
      toast.success(result.duplicate ? t("settingsDetail.alreadyRemembered") : t("settingsDetail.memorySaved"));
      setText("");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setRemoving(id);
    try {
      await clientApi(`/copilot/memory/${id}`, { method: "DELETE" });
      toast.success(t("settingsDetail.memoryRemoved"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemoving(null);
    }
  };

  return (
    <div id="memory" className="scroll-mt-20">
      <Section title={t("settingsDetail.memoryTitle")} hint={t("settingsDetail.memoryDescription")}>
        {items.length ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {items.map((item) => (
              <li key={item.id} className="flex items-start gap-3 px-3 py-2.5">
                <Brain className="mt-0.5 size-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="text-sm break-words">
                    {item.text}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {locale === "en" ? timeAgo(item.createdAt, dateLocale) : new Date(item.createdAt).toLocaleString(latinDigitsLocale(locale))}
                  </p>
                </div>
                {canWrite && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t("settingsDetail.forget", { itemText: isolateText(item.text) })}
                    onClick={() => remove(item.id)}
                    loading={removing === item.id}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">{t("settingsDetail.memoryEmpty")}</p>
        )}
        {canWrite && (
          <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder={t("settingsDetail.memoryExample")}
              aria-label={t("settingsDetail.memoryInput")}
            />
            <Button type="submit" size="sm" variant="outline" loading={saving} disabled={text.trim().length < 2} className="shrink-0">
              <Plus aria-hidden /> {t("settingsDetail.remember")}
            </Button>
          </form>
        )}
      </Section>
    </div>
  );
}
