"use client";

import type { CopilotAskResult, CopilotFact, CopilotMessageView, CopilotThreadView } from "@financeos/core";
import { ArrowUp, History, Link2, MessageSquarePlus, Sparkles, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { takeHandOff } from "@/components/ai/hand-off";
import { useApp } from "@/components/app/app-context";
import { Button } from "@/components/ui/button";
import { Sheet, SheetHeader, SheetPanel, SheetPopup, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { ActionCards, RememberedNotes } from "./action-cards";
import type { CopilotThreadDetail, CopilotThreadList } from "./types";

const FALLBACK_REASON_KEYS: Record<string, MessageKey> = {
  not_configured: "planningUi.copilotScreen.reasonNotConfigured",
  disabled: "planningUi.copilotScreen.reasonDisabled",
  budget: "planningUi.copilotScreen.reasonBudget",
  credits: "planningUi.copilotScreen.reasonCredits",
  rate_limited: "planningUi.copilotScreen.reasonRateLimited",
  refusal: "planningUi.copilotScreen.reasonRefusal",
  max_tokens: "planningUi.copilotScreen.reasonMaxTokens",
};

/** Things to tell the copilot, offered next to the questions to people who can edit. */
const TELL_KEYS: MessageKey[] = ["planningUi.copilotScreen.tellExample1", "planningUi.copilotScreen.tellExample2"];

type Pending = { id: string; content: string };

/**
 * Questions about the workspace's own records, and changes to them. Every
 * figure beside an answer comes from the ledger's query layer and links to
 * the records behind it; the words may come from the model, the numbers never
 * do. A change the copilot prepares is a card that does nothing until the
 * user confirms it.
 */
export function CopilotView({ list, current, initialQuestion }: { list: CopilotThreadList; current: CopilotThreadDetail | null; initialQuestion?: string }) {
  const router = useRouter();
  const { canWrite } = useApp();
  const { t } = useLocale();
  const [threads, setThreads] = useState<CopilotThreadView[]>(list.items);
  const [threadId, setThreadId] = useState<string | null>(current?.thread.id ?? null);
  const [messages, setMessages] = useState<CopilotMessageView[]>(current?.messages ?? []);
  const [pending, setPending] = useState<Pending | null>(null);
  const [draft, setDraft] = useState(initialQuestion ?? "");
  const [historyOpen, setHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const askedInitial = useRef(false);
  // Goes up whenever the conversation on screen is left: an answer still on its way belongs to the old one.
  const conversation = useRef(0);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
  }, []);

  const ask = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || pending) return;
      const asked = conversation.current;
      setPending({ id: `pending-${Date.now()}`, content: message });
      setDraft("");
      scrollToEnd();
      try {
        const result = await clientApi<CopilotAskResult>("/copilot/ask", { method: "POST", body: { message, ...(threadId ? { threadId } : {}) } });
        setThreads((previous) => [result.thread, ...previous.filter((t) => t.id !== result.thread.id)]);
        if (asked !== conversation.current) return;
        // A "yes" confirms earlier suggestions: their cards change too.
        const changed = new Map((result.updated ?? []).map((m) => [m.id, m]));
        setMessages((previous) => [...previous.map((m) => changed.get(m.id) ?? m), result.question, result.answer]);
        if (changed.size) router.refresh();
        if (!threadId) {
          setThreadId(result.thread.id);
          window.history.replaceState(null, "", `/ai/copilot?thread=${result.thread.id}`);
        }
      } catch (error) {
        toast.error(errorMessage(error));
        if (asked === conversation.current) setDraft(message);
      } finally {
        if (asked === conversation.current) {
          setPending(null);
          scrollToEnd();
        }
      }
    },
    [pending, threadId, scrollToEnd, router],
  );

  const replaceMessage = useCallback((next: CopilotMessageView) => {
    setMessages((previous) => previous.map((m) => (m.id === next.id ? next : m)));
  }, []);

  // A question typed elsewhere in the app is asked at once; one from a link waits in the box.
  useEffect(() => {
    if (initialQuestion && !askedInitial.current) {
      askedInitial.current = true;
      if (takeHandOff("ask", initialQuestion)) void ask(initialQuestion);
    }
  }, [initialQuestion, ask]);

  // An opened conversation starts at its latest message.
  const openedWithMessages = useRef(Boolean(current?.messages.length));
  useEffect(() => {
    if (openedWithMessages.current) endRef.current?.scrollIntoView({ block: "end" });
  }, []);

  // The address alone does not empty the screen: after a first answer this is still the same "new conversation" page.
  const leave = () => {
    conversation.current += 1;
    setThreadId(null);
    setMessages([]);
    setPending(null);
    setDraft("");
    router.push("/ai/copilot");
  };

  const startNew = () => {
    setHistoryOpen(false);
    if (!threadId && !messages.length && !pending) return;
    leave();
  };

  const open = (id: string) => {
    setHistoryOpen(false);
    if (id === threadId) return;
    conversation.current += 1;
    router.push(`/ai/copilot?thread=${id}`);
  };

  const remove = async (id: string) => {
    try {
      await clientApi(`/copilot/threads/${id}`, { method: "DELETE" });
      setThreads((previous) => previous.filter((t) => t.id !== id));
      toast.success(t("planningUi.copilotScreen.conversationDeleted"));
      if (id === threadId) leave();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const lastAnswer = [...messages].reverse().find((m) => m.role === "assistant");
  const empty = !messages.length && !pending;

  const threadList = <ThreadList threads={threads} activeId={threadId} onOpen={open} onDelete={remove} onNew={startNew} />;

  return (
    <div className="flex min-h-[calc(100dvh-10rem)] gap-6">
      <aside className="hidden w-60 shrink-0 flex-col gap-2 lg:flex">{threadList}</aside>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetPopup side="left" className="w-80 max-w-[85vw]">
          <SheetHeader>
            <SheetTitle>{t("planningUi.copilotScreen.conversations")}</SheetTitle>
          </SheetHeader>
          <SheetPanel className="flex flex-col gap-2">{threadList}</SheetPanel>
        </SheetPopup>
      </Sheet>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="mb-3 flex items-center justify-between gap-2 lg:hidden">
          <Button variant="outline" size="sm" onClick={() => setHistoryOpen(true)}>
            <History aria-hidden />
            {t("planningUi.copilotScreen.history")}
          </Button>
          <Button variant="ghost" size="sm" onClick={startNew} disabled={empty}>
            <MessageSquarePlus aria-hidden />
            {t("planningUi.copilotScreen.new")}
          </Button>
        </div>

        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col">
          {empty ? (
            <Intro
              ai={list.ai}
              suggestions={canWrite ? [...list.suggestions.slice(0, 4), ...TELL_KEYS.map((key) => t(key))] : list.suggestions}
              onAsk={ask}
              canWrite={canWrite}
            />
          ) : (
            <ol className="flex flex-col gap-6 pb-6">
              {messages.map((message) =>
                message.role === "user" ? (
                  <UserBubble key={message.id}>{message.content}</UserBubble>
                ) : (
                  <Answer
                    key={message.id}
                    message={message}
                    onAsk={ask}
                    onUpdate={replaceMessage}
                    canWrite={canWrite}
                    showFollowUps={message.id === lastAnswer?.id && !pending}
                  />
                ),
              )}
              {pending && (
                <>
                  <UserBubble>{pending.content}</UserBubble>
                  <li className="flex gap-3" aria-live="polite">
                    <AnswerAvatar />
                    <p className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
                      <span className="flex gap-1" aria-hidden>
                        <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60" />
                        <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60 [animation-delay:150ms]" />
                        <span className="size-1.5 animate-pulse rounded-full bg-muted-foreground/60 [animation-delay:300ms]" />
                      </span>
                      {t("planningUi.copilotScreen.lookingThrough")}
                    </p>
                  </li>
                </>
              )}
            </ol>
          )}
          <div ref={endRef} />

          <Composer value={draft} onChange={setDraft} onSubmit={() => ask(draft)} busy={Boolean(pending)} ai={list.ai} canWrite={canWrite} />
        </div>
      </section>
    </div>
  );
}

function ThreadList({
  threads,
  activeId,
  onOpen,
  onDelete,
  onNew,
}: {
  threads: CopilotThreadView[];
  activeId: string | null;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onNew: () => void;
}) {
  const { locale, dateLocale } = useApp();
  const { t } = useLocale();
  return (
    <>
      <Button variant="outline" className="w-full justify-start" onClick={onNew}>
        <MessageSquarePlus aria-hidden />
        {t("planningUi.copilotScreen.newConversation")}
      </Button>
      {threads.length ? (
        <ul className="flex flex-col gap-0.5">
          {threads.map((thread) => (
            <li key={thread.id} className="group relative">
              <button
                type="button"
                onClick={() => onOpen(thread.id)}
                className={cn(
                  "flex w-full flex-col rounded-lg px-2.5 py-2 pe-9 text-start transition-colors hover:bg-accent/60",
                  thread.id === activeId && "bg-accent",
                )}
              >
                <span className="truncate text-sm">{thread.title}</span>
                <span className="text-xs text-muted-foreground">{timeAgo(thread.updatedAt, dateLocale)}</span>
              </button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t("planningUi.copilotScreen.deleteAria", { title: thread.title })}
                onClick={() => onDelete(thread.id)}
                className="absolute top-2 end-1.5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
              >
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("planningUi.copilotScreen.conversationsAppear")}</p>
      )}
    </>
  );
}

function Intro({ ai, suggestions, onAsk, canWrite }: { ai: CopilotThreadList["ai"]; suggestions: string[]; onAsk: (text: string) => void; canWrite: boolean }) {
  const { t } = useLocale();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-10 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
        <Sparkles className="size-6" aria-hidden />
      </div>
      <div className="max-w-md space-y-2">
        <h2 className="font-semibold text-xl tracking-tight">
          {canWrite ? t("planningUi.copilotScreen.askAboutMoneyRecord") : t("planningUi.copilotScreen.askAboutMoney")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("planningUi.copilotScreen.introLanguages")}
          {canWrite ? t("planningUi.copilotScreen.introWrite") : t("planningUi.copilotScreen.introRead")}
        </p>
        <AiStatus ai={ai} canWrite={canWrite} />
      </div>
      <div className="grid w-full max-w-xl gap-2 sm:grid-cols-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => onAsk(suggestion)}
            className="rounded-xl border border-border bg-card px-3.5 py-3 text-start text-sm transition-colors hover:bg-accent/50"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

function AiStatus({ ai, canWrite }: { ai: CopilotThreadList["ai"]; canWrite: boolean }) {
  const { t } = useLocale();
  const reasonKey = FALLBACK_REASON_KEYS[ai.reason ?? "not_configured"];
  return (
    <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className={cn("size-1.5 rounded-full", ai.available ? "bg-emerald-500" : "bg-amber-500")} aria-hidden />
      {ai.available
        ? t("planningUi.copilotScreen.aiUsing", {
            model: ai.model ?? t("planningUi.copilotScreen.aiName"),
            mode: canWrite ? t("planningUi.copilotScreen.modeWrite") : t("planningUi.copilotScreen.modeRead"),
          })
        : t("planningUi.copilotScreen.builtInAnswers", { reason: reasonKey ? t(reasonKey) : t("planningUi.copilotScreen.aiUnavailable") })}
      {!ai.available && ai.reason === "credits" && (
        <Link href="/settings/billing" className="underline underline-offset-4 hover:text-foreground">
          {t("planningUi.copilotScreen.getCredits")}
        </Link>
      )}
    </p>
  );
}

function UserBubble({ children }: { children: ReactNode }) {
  return (
    <li className="flex justify-end">
      <p dir="auto" className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-primary px-3.5 py-2 text-primary-foreground text-sm">
        {children}
      </p>
    </li>
  );
}

function AnswerAvatar() {
  return (
    <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400" aria-hidden>
      <Sparkles className="size-4" />
    </div>
  );
}

function Answer({
  message,
  onAsk,
  onUpdate,
  canWrite,
  showFollowUps,
}: {
  message: CopilotMessageView;
  onAsk: (text: string) => void;
  onUpdate: (message: CopilotMessageView) => void;
  canWrite: boolean;
  showFollowUps: boolean;
}) {
  const { t } = useLocale();
  const data = message.data;
  const facts = data.facts ?? [];
  const sources = data.sources ?? [];
  const queries = data.toolCalls?.length ?? 0;
  const reasonKey = data.fallbackReason ? FALLBACK_REASON_KEYS[data.fallbackReason] : undefined;
  return (
    <li className="flex gap-3">
      <AnswerAvatar />
      <div className="min-w-0 flex-1 space-y-3">
        <RichText text={message.content} />
        <ActionCards message={message} canWrite={canWrite} onUpdate={onUpdate} />
        <RememberedNotes items={data.remembered ?? []} />
        {facts.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {facts.map((fact) => (
              <FactCard key={`${fact.label}|${fact.value}|${fact.href ?? ""}`} fact={fact} />
            ))}
          </div>
        )}
        {sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">{t("planningUi.copilotScreen.sources")}</span>
            {sources.map((source) => (
              <Link
                key={source.href}
                href={source.href}
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
              >
                <Link2 className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{source.label}</span>
              </Link>
            ))}
          </div>
        )}
        <p className="text-[11px] text-muted-foreground/80">
          {data.mode === "ai"
            ? t("planningUi.copilotScreen.answeredBy", {
                model: data.model ?? t("planningUi.copilotScreen.aiName"),
                queries: queries === 1 ? t("planningUi.copilotScreen.queryOne") : t("planningUi.copilotScreen.queryMany", { count: queries }),
              })
            : reasonKey
              ? t("planningUi.copilotScreen.builtInAnswerReason", { reason: t(reasonKey) })
              : data.fallbackReason
                ? t("planningUi.copilotScreen.builtInAnswerReason", { reason: t("planningUi.copilotScreen.couldntAnswer") })
                : t("planningUi.copilotScreen.builtInAnswer")}
        </p>
        {showFollowUps && data.followUps && data.followUps.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {data.followUps.map((followUp) => (
              <button
                key={followUp}
                type="button"
                onClick={() => onAsk(followUp)}
                className="rounded-full border border-border px-3 py-1 text-xs transition-colors hover:bg-accent/60"
              >
                {followUp}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

const TONES: Record<NonNullable<CopilotFact["tone"]>, string> = {
  positive: "text-emerald-600 dark:text-emerald-400",
  negative: "text-foreground",
  warning: "text-amber-600 dark:text-amber-400",
};

function FactCard({ fact }: { fact: CopilotFact }) {
  const { t } = useLocale();
  const body = (
    <>
      <span className="flex items-center gap-1.5">
        <span className="truncate text-xs text-muted-foreground">{fact.label}</span>
        {fact.estimate && (
          <span className="shrink-0 rounded border border-border px-1 text-[10px] text-muted-foreground uppercase tracking-wide">
            {t("planningUi.copilotScreen.estimate")}
          </span>
        )}
      </span>
      <span className={cn("mt-0.5 block truncate font-medium text-sm tabular-nums", fact.tone ? TONES[fact.tone] : "text-foreground")}>
        {/^[+\-−]/.test(fact.value) ? `\u200E${fact.value}` : fact.value}
      </span>
    </>
  );
  const className = "block min-w-0 rounded-xl border border-border bg-card px-3 py-2.5";
  return fact.href ? (
    <Link href={fact.href} className={cn(className, "transition-colors hover:bg-accent/50")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Paragraphs, "- " lists and **bold**; nothing else from the model is interpreted. */
function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    // One direction for the whole answer, from its own first words: it may not be in the interface language.
    <div dir="auto" className="space-y-2 text-sm leading-relaxed">
      {blocks.map((block, index) => {
        const lines = block.split("\n");
        const bullets = lines.every((line) => /^\s*([-•*]|\d+\.)\s+/.test(line));
        return bullets ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: static text split
          <ul key={index} className="list-disc space-y-1 ps-5">
            {lines.map((line, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static text split
              <li key={i}>{inline(line.replace(/^\s*([-•*]|\d+\.)\s+/, ""))}</li>
            ))}
          </ul>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: static text split
          <p key={index} className="whitespace-pre-wrap">
            {inline(block)}
          </p>
        );
      })}
    </div>
  );
}

function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: static text split
      <strong key={index} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: static text split
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}

function Composer({
  value,
  onChange,
  onSubmit,
  busy,
  ai,
  canWrite,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  ai: CopilotThreadList["ai"];
  canWrite: boolean;
}) {
  const { t } = useLocale();
  return (
    <form
      className="sticky bottom-0 mt-auto bg-background/95 pt-2 pb-1 backdrop-blur"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="relative">
        <Textarea
          dir={value ? "auto" : undefined}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends; Shift+Enter is a new line; never interrupt Bangla/IME composition.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onSubmit();
            }
          }}
          placeholder={canWrite ? t("planningUi.copilotScreen.composerWrite") : t("planningUi.copilotScreen.composerRead")}
          aria-label={t("planningUi.copilotScreen.messageCopilot")}
          maxLength={2000}
          rows={1}
          className="pe-12 [&_textarea]:max-h-40 [&_textarea]:min-h-11"
        />
        <Button
          type="submit"
          size="icon-sm"
          aria-label={t("planningUi.copilotScreen.send")}
          disabled={busy || !value.trim()}
          loading={busy}
          className="absolute end-2 bottom-2"
        >
          <ArrowUp aria-hidden />
        </Button>
      </div>
      <p className="mt-1.5 hidden text-center text-[11px] text-muted-foreground sm:block">
        {canWrite ? t("planningUi.copilotScreen.changesAreSuggestions") : t("planningUi.copilotScreen.readOnly")} ·{" "}
        {t("planningUi.copilotScreen.figuresFromLedger")} ·{" "}
        {ai.available ? t("planningUi.copilotScreen.wordedByAi") : t("planningUi.copilotScreen.builtInWording")}
      </p>
    </form>
  );
}
