"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Camera, ClipboardPaste, type LucideIcon, Mic, Plug, Settings, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { openAddTransaction } from "@/components/app/global-actions";
import { destinations } from "@/components/app/nav";
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogPopup,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
  CommandPanel,
  CommandSeparator,
} from "@/components/ui/command";
import { useLocale } from "@/lib/locale-context";

type PaletteItem = { id: string; label: string; hint?: string; icon: LucideIcon; run: () => void; keywords?: string };
type PaletteGroup = { value: string; label: string; items: PaletteItem[] };

function translateNav(value: string, t: ReturnType<typeof useLocale>["t"]) {
  const keys: Record<string, string> = {
    Home: "home",
    Overview: "overview",
    "AI Inbox": "aiInbox",
    Insights: "insights",
    Money: "money",
    Transactions: "transactions",
    Accounts: "accounts",
    Planning: "planning",
    Business: "business",
    Grow: "grow",
    Wealth: "wealth",
    Goals: "goals",
  };
  return keys[value] ? t(`shell.nav.${keys[value]}` as never) : value;
}

/**
 * ⌘K: go anywhere, record something, or ask the Copilot. A question goes to
 * the Copilot page, which answers only from the ledger.
 */
export function CommandPalette() {
  const router = useRouter();
  const { workspace } = useApp();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<{ query?: string }>).detail;
      setQuery(detail?.query ?? "");
      setOpen(true);
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("ew:command", onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("ew:command", onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const go = (href: string) => () => {
    setOpen(false);
    router.push(href);
  };

  // `go` closes over router and setOpen only, both stable.
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  const groups = useMemo<PaletteGroup[]>(() => {
    const trimmed = query.trim();
    const ask: PaletteGroup[] = trimmed
      ? [
          {
            value: "ask",
            label: t("shell.command.askAi"),
            items: [
              {
                id: "ask",
                label: t("shell.command.ask", { query: trimmed }),
                hint: t("shell.command.ledgerHint"),
                icon: Sparkles,
                keywords: trimmed,
                run: go(`/ai/copilot?q=${encodeURIComponent(trimmed)}`),
              },
              {
                id: "capture",
                label: t("shell.command.record", { query: trimmed }),
                hint: t("shell.command.draftHint"),
                icon: ClipboardPaste,
                keywords: trimmed,
                run: go(`/capture?mode=text&text=${encodeURIComponent(trimmed)}`),
              },
            ],
          },
        ]
      : [];
    const actions: PaletteGroup = {
      value: "actions",
      label: t("shell.command.actions"),
      items: [
        {
          id: "a-expense",
          label: t("shell.command.addExpense"),
          icon: ArrowUpRight,
          run: () => {
            setOpen(false);
            openAddTransaction("expense");
          },
        },
        {
          id: "a-income",
          label: t("shell.command.addIncome"),
          icon: ArrowDownLeft,
          run: () => {
            setOpen(false);
            openAddTransaction("income");
          },
        },
        {
          id: "a-transfer",
          label: t("shell.command.addTransfer"),
          icon: ArrowLeftRight,
          run: () => {
            setOpen(false);
            openAddTransaction("transfer");
          },
        },
        { id: "a-scan", label: t("shell.command.scan"), icon: Camera, run: go("/capture?mode=screenshot") },
        { id: "a-voice", label: t("shell.command.voice"), icon: Mic, run: go("/capture?mode=voice") },
      ],
    };
    const pages: PaletteGroup = {
      value: "pages",
      label: t("shell.command.goTo"),
      // Every tab too, so "assets" or "budgets" jumps straight there.
      items: [
        ...destinations(workspace.kind).map((item) => ({
          id: `p-${item.href}`,
          label: translateNav(item.title, t),
          hint: translateNav(item.group, t),
          icon: item.icon,
          run: go(item.href),
        })),
        { id: "p-integrations", label: t("shell.nav.integrations"), hint: t("shell.command.settings"), icon: Plug, run: go("/integrations") },
        { id: "p-settings", label: t("shell.nav.settings"), hint: t("shell.command.workspace"), icon: Settings, run: go("/settings") },
      ],
    };
    return [...ask, actions, pages];
  }, [query, workspace.kind, t]);

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandDialogPopup instant>
        <Command items={groups}>
          <CommandInput placeholder={t("shell.command.search")} value={query} onChange={(event) => setQuery(event.target.value)} />
          <CommandPanel>
            <CommandEmpty>
              <p className="py-6 text-center text-sm text-muted-foreground">{t("shell.command.empty")}</p>
            </CommandEmpty>
            <CommandList>
              {(group: PaletteGroup, index: number) => (
                <Fragment key={group.value}>
                  <CommandGroup items={group.items}>
                    <CommandGroupLabel>{group.label}</CommandGroupLabel>
                    <CommandCollection>
                      {(item: PaletteItem) => (
                        <CommandItem
                          key={item.id}
                          value={`${item.label} ${item.hint ?? ""} ${item.keywords ?? ""}`}
                          onClick={item.run}
                          className="flex items-center gap-3"
                        >
                          <item.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                          <span className="min-w-0 flex-1 truncate text-sm">{item.label}</span>
                          {item.hint && <span className="shrink-0 text-xs text-muted-foreground">{item.hint}</span>}
                        </CommandItem>
                      )}
                    </CommandCollection>
                  </CommandGroup>
                  {index < groups.length - 1 && <CommandSeparator />}
                </Fragment>
              )}
            </CommandList>
          </CommandPanel>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  );
}
