"use client";

import { minorToInput, parseMoneyInput, type TransactionType } from "@financeos/core";
import { Archive, FlaskConical, Pencil, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { CATEGORY_TILE, CategoryTile } from "@/components/app/blocks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Switch } from "@/components/ui/switch";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Account, Category, Project, Rule } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { isolateText } from "@/lib/i18n";
import type { en } from "@/lib/i18n/messages/en";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { latinDigits } from "./digits";
import { SettingsCard } from "./settings-page";

const NONE = "__none__";
const ICONS = [
  "utensils",
  "shopping-basket",
  "car",
  "house",
  "receipt",
  "zap",
  "wifi",
  "smartphone",
  "shopping-bag",
  "heart-pulse",
  "graduation-cap",
  "users",
  "plane",
  "repeat",
  "sparkles",
  "server",
  "megaphone",
  "code",
  "briefcase",
  "gift",
  "landmark",
  "package",
  "circle-dashed",
] as const;

// ------------------------------------------------------------------ categories

export function CategorySettings({ categories }: { categories: Category[] }) {
  const { t } = useLocale();
  const { canWrite } = useApp();
  const router = useRouter();
  const [editing, setEditing] = useState<Category | "new-expense" | "new-income" | null>(null);

  const archive = async (category: Category) => {
    try {
      const result = await clientApi<{ archived?: boolean }>(`/categories/${category.id}`, { method: "DELETE" });
      toast.success(
        result.archived
          ? t("settingsDetail.categoryArchived", { name: isolateText(category.name) })
          : t("settingsDetail.categoryDeleted", { name: isolateText(category.name) }),
      );
      invalidateApiCache("/categories");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const section = (kind: "expense" | "income") => {
    const list = categories.filter((c) => c.kind === kind);
    const parents = list.filter((c) => !c.parentId);
    return (
      <SettingsCard
        title={kind === "expense" ? t("settingsDetail.spendingCategories") : t("settingsDetail.incomeCategories")}
        footer={
          canWrite ? (
            <Button size="sm" variant="outline" onClick={() => setEditing(kind === "expense" ? "new-expense" : "new-income")}>
              <Plus className="size-3.5" /> {t("settingsDetail.addCategory")}
            </Button>
          ) : undefined
        }
      >
        <ul className="divide-y divide-border">
          {parents.map((parent) => (
            <li key={parent.id} className="py-1.5">
              <CategoryRow category={parent} onEdit={() => setEditing(parent)} onArchive={() => void archive(parent)} canWrite={canWrite} />
              {list
                .filter((child) => child.parentId === parent.id)
                .map((child) => (
                  <div key={child.id} className="ps-9">
                    <CategoryRow category={child} onEdit={() => setEditing(child)} onArchive={() => void archive(child)} canWrite={canWrite} />
                  </div>
                ))}
            </li>
          ))}
        </ul>
      </SettingsCard>
    );
  };

  return (
    <>
      {section("expense")}
      {section("income")}
      <CategoryDialog
        category={typeof editing === "object" ? editing : null}
        kind={editing === "new-income" ? "income" : editing === "new-expense" ? "expense" : typeof editing === "object" && editing ? editing.kind : "expense"}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        parents={categories.filter((c) => !c.parentId && !c.archived)}
      />
    </>
  );
}

function CategoryRow({ category, onEdit, onArchive, canWrite }: { category: Category; onEdit: () => void; onArchive: () => void; canWrite: boolean }) {
  const { t } = useLocale();
  return (
    <div className={cn("group flex items-center gap-3 py-1", category.archived && "opacity-50")}>
      <CategoryTile icon={category.icon} color={category.color} size="sm" />
      <span className="min-w-0 flex-1 truncate text-sm">{category.name}</span>
      {category.archived && <Badge variant="outline">{t("settingsDetail.archived")}</Badge>}
      {canWrite && !category.archived && (
        <span className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 touch:opacity-100">
          <Button size="icon-xs" variant="ghost" aria-label={t("settingsDetail.editCategory", { name: isolateText(category.name) })} onClick={onEdit}>
            <Pencil />
          </Button>
          <Button size="icon-xs" variant="ghost" aria-label={t("settingsDetail.archiveCategory", { name: isolateText(category.name) })} onClick={onArchive}>
            <Archive />
          </Button>
        </span>
      )}
    </div>
  );
}

function CategoryDialog({
  category,
  kind,
  open,
  onOpenChange,
  parents,
}: {
  category: Category | null;
  kind: "expense" | "income";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parents: Category[];
}) {
  const { t } = useLocale();
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [parentId, setParentId] = useState(NONE);
  const [icon, setIcon] = useState("circle-dashed");
  const [color, setColor] = useState("neutral");
  const [busy, setBusy] = useState(false);
  const [initialised, setInitialised] = useState<string | null>(null);

  const key = `${open}:${category?.id ?? kind}`;
  // Closing forgets the draft, so the next "new" starts empty.
  if (!open && initialised !== null) setInitialised(null);
  if (open && initialised !== key) {
    setInitialised(key);
    setName(category?.name ?? "");
    setParentId(category?.parentId ?? NONE);
    setIcon(category?.icon ?? "circle-dashed");
    setColor(category?.color ?? "neutral");
  }

  const save = async () => {
    setBusy(true);
    const body = { name: name.trim(), kind, parentId: parentId === NONE ? null : parentId, icon, color };
    try {
      if (category) await clientApi(`/categories/${category.id}`, { method: "PATCH", body });
      else await clientApi("/categories", { method: "POST", body });
      toast.success(category ? t("settingsDetail.categoryUpdated") : t("settingsDetail.categoryAdded"));
      invalidateApiCache("/categories");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {category
              ? t("settingsDetail.editCategory", { name: isolateText(category.name) })
              : kind === "expense"
                ? t("settingsDetail.newExpenseCategory")
                : t("settingsDetail.newIncomeCategory")}
          </DialogTitle>
        </DialogHeader>
        <DialogPanel className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor={`${id}-name`}>{t("settingsDetail.name")}</Label>
            <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="space-y-1">
            <Label>{t("settingsDetail.inside")}</Label>
            <Select value={parentId} onValueChange={(v) => typeof v === "string" && setParentId(v)}>
              <SelectTrigger>
                <SelectValue>{parents.find((p) => p.id === parentId)?.name ?? t("settingsDetail.topLevel")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>{t("settingsDetail.topLevel")}</SelectItem>
                {parents
                  .filter((p) => p.kind === kind && p.id !== category?.id)
                  .map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("settingsDetail.icon")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setIcon(name)}
                  className={cn("rounded-md p-0.5 ring-offset-1", icon === name && "ring-2 ring-ring")}
                  aria-label={t(`settingsDetail.icons.${name}`)}
                >
                  <CategoryTile icon={name} color={color} size="sm" />
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>{t("settingsDetail.colour")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CATEGORY_TILE) as Array<keyof typeof en.settingsDetail.colours>).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setColor(name)}
                  aria-label={t(`settingsDetail.colours.${name}`)}
                  className={cn("size-6 rounded-md ring-offset-1", CATEGORY_TILE[name], color === name && "ring-2 ring-ring")}
                />
              ))}
            </div>
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t("settingsDetail.cancel")}
          </Button>
          <Button size="sm" loading={busy} disabled={!name.trim()} onClick={() => void save()}>
            {t("settingsDetail.save")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

// ----------------------------------------------------------------------- rules

const FIELDS = [
  { value: "merchant", label: "settingsDetail.merchant" as const },
  { value: "description", label: "settingsDetail.description" as const },
  { value: "amount", label: "settingsDetail.amount" as const },
  { value: "currency", label: "settingsDetail.currency" as const },
  { value: "account", label: "settingsDetail.account" as const },
  { value: "source", label: "settingsDetail.source" as const },
  { value: "reference", label: "settingsDetail.reference" as const },
];
const TEXT_OPERATORS = [
  { value: "contains", label: "settingsDetail.contains" as const },
  { value: "equals", label: "settingsDetail.is" as const },
  { value: "starts_with", label: "settingsDetail.startsWith" as const },
  { value: "not_contains", label: "settingsDetail.notContains" as const },
];
const NUMBER_OPERATORS = [
  { value: "gt", label: "settingsDetail.moreThan" as const },
  { value: "gte", label: "settingsDetail.atLeast" as const },
  { value: "lt", label: "settingsDetail.lessThan" as const },
  { value: "equals", label: "settingsDetail.equals" as const },
];

/** Operators the API and MCP accept but this form does not offer. */
const OTHER_OPERATORS = [
  { value: "not_equals", label: "settingsDetail.isNot" as const },
  { value: "ends_with", label: "settingsDetail.endsWith" as const },
  { value: "lte", label: "settingsDetail.atMost" as const },
  { value: "between", label: "settingsDetail.between" as const },
];

type Condition = { field: string; operator: string; value: string };

export function RuleSettings({ rules, categories, projects, accounts }: { rules: Rule[]; categories: Category[]; projects: Project[]; accounts: Account[] }) {
  const { t, locale } = useLocale();
  const { canWrite, money } = useApp();
  const router = useRouter();
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const [testing, setTesting] = useState(false);

  const describe = (rule: Rule) => {
    const conditions = rule.conditions
      .map((c) => {
        const fieldLabel = FIELDS.find((f) => f.value === c.field)?.label;
        const field = fieldLabel ? t(fieldLabel) : c.field;
        const operatorLabel = [...TEXT_OPERATORS, ...NUMBER_OPERATORS, ...OTHER_OPERATORS].find((o) => o.value === c.operator)?.label;
        const operator = operatorLabel ? t(operatorLabel) : c.operator;
        const value =
          c.field === "amount" ? money(Number(c.value)) : c.field === "account" ? (accounts.find((a) => a.id === c.value)?.name ?? c.value) : `“${c.value}”`;
        return `${field} ${operator} ${isolateText(value)}`;
      })
      .join(rule.match === "all" ? ` ${t("settingsDetail.and")} ` : ` ${t("settingsDetail.or")} `);
    const actions = [
      rule.actions.categoryId && t("settingsDetail.ruleCategory", { name: isolateText(categories.find((c) => c.id === rule.actions.categoryId)?.name ?? "?") }),
      rule.actions.projectId && t("settingsDetail.ruleProject", { name: isolateText(projects.find((p) => p.id === rule.actions.projectId)?.name ?? "?") }),
      rule.actions.type &&
        t("settingsDetail.ruleType", {
          type:
            rule.actions.type === "expense" || rule.actions.type === "income" || rule.actions.type === "transfer"
              ? t(`settingsDetail.transactionKinds.${rule.actions.type}`)
              : t(`money.transactions.typeLabels.${rule.actions.type as TransactionType}`),
        }),
      rule.actions.requireReview && t("settingsDetail.ruleConfirm"),
      rule.actions.ignore && t("settingsDetail.ruleSkip"),
    ]
      .filter(Boolean)
      .join(locale === "en" ? ", " : "، ");
    return { conditions, actions };
  };

  const remove = async (rule: Rule) => {
    try {
      await clientApi(`/rules/${rule.id}`, { method: "DELETE" });
      toast.success(t("settingsDetail.ruleDeleted"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const toggle = async (rule: Rule, enabled: boolean) => {
    try {
      await clientApi(`/rules/${rule.id}`, { method: "PUT", body: { enabled } });
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <>
      <SettingsCard
        title={t("settingsDetail.rules")}
        description={t("settingsDetail.rulesDescription")}
        footer={
          canWrite ? (
            <>
              <Button size="sm" variant="outline" onClick={() => setTesting(true)}>
                <FlaskConical className="size-3.5" /> {t("settingsDetail.test")}
              </Button>
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus className="size-3.5" /> {t("settingsDetail.newRule")}
              </Button>
            </>
          ) : undefined
        }
      >
        {rules.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{t("settingsDetail.rulesEmpty")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rules.map((rule) => {
              const text = describe(rule);
              return (
                <li key={rule.id} className="flex items-start gap-3 py-2.5">
                  <Switch
                    checked={rule.enabled}
                    onCheckedChange={(value) => void toggle(rule, value)}
                    disabled={!canWrite}
                    aria-label={t("settingsDetail.enableRule", { name: isolateText(rule.name) })}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      <span className="me-1.5 rounded bg-muted px-1 text-[11px] tabular-nums text-muted-foreground">{rule.priority}</span>
                      {rule.name}
                    </p>
                    <p className="text-xs text-muted-foreground">{t("settingsDetail.ruleSummary", { conditions: text.conditions, actions: text.actions })}</p>
                    <p className="text-[11px] text-muted-foreground/80">{t("settingsDetail.ruleApplied", { count: rule.timesApplied })}</p>
                  </div>
                  {canWrite && (
                    <div className="flex gap-1">
                      <Button size="icon-xs" variant="ghost" aria-label={t("settingsDetail.editRule")} onClick={() => setEditing(rule)}>
                        <Pencil />
                      </Button>
                      <Button size="icon-xs" variant="ghost" aria-label={t("settingsDetail.deleteRule")} onClick={() => void remove(rule)}>
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SettingsCard>
      <RuleDialog
        open={editing !== null}
        rule={editing === "new" ? null : editing}
        onOpenChange={(open) => !open && setEditing(null)}
        categories={categories}
        projects={projects}
        accounts={accounts}
      />
      <RuleTestDialog open={testing} onOpenChange={setTesting} describe={describe} rules={rules} />
    </>
  );
}

function RuleDialog({
  open,
  rule,
  onOpenChange,
  categories,
  projects,
  accounts,
}: {
  open: boolean;
  rule: Rule | null;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  projects: Project[];
  accounts: Account[];
}) {
  const { t } = useLocale();
  const router = useRouter();
  const { isBusiness, workspace } = useApp();
  const [name, setName] = useState("");
  const [priority, setPriority] = useState("100");
  const [match, setMatch] = useState<"all" | "any">("all");
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [categoryId, setCategoryId] = useState(NONE);
  const [projectId, setProjectId] = useState(NONE);
  const [requireReview, setRequireReview] = useState(false);
  const [ignore, setIgnore] = useState(false);
  const [stop, setStop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [initialised, setInitialised] = useState<string | null>(null);

  const key = `${open}:${rule?.id ?? "new"}`;
  // Closing forgets the draft, so the next "new" starts empty.
  if (!open && initialised !== null) setInitialised(null);
  if (open && initialised !== key) {
    setInitialised(key);
    setName(rule?.name ?? "");
    setPriority(String(rule?.priority ?? 100));
    setMatch(rule?.match ?? "all");
    setConditions(
      rule?.conditions.map((c) => ({
        field: c.field,
        operator: c.operator,
        // A rule made through the API may hold a fraction of a minor unit; showing it raw would save it 100 times too large.
        value: c.field === "amount" && Number.isFinite(Number(c.value)) ? minorToInput(Math.round(Number(c.value)), workspace.baseCurrency) : String(c.value),
      })) ?? [{ field: "merchant", operator: "contains", value: "" }],
    );
    setCategoryId(rule?.actions.categoryId ?? NONE);
    setProjectId(rule?.actions.projectId ?? NONE);
    setRequireReview(Boolean(rule?.actions.requireReview));
    setIgnore(Boolean(rule?.actions.ignore));
    setStop(Boolean(rule?.stopProcessing));
  }

  const setCondition = (index: number, change: Partial<Condition>) =>
    setConditions((list) =>
      list.map((c, i) => {
        if (i !== index) return c;
        const next = { ...c, ...change };
        if (change.field) next.operator = change.field === "amount" ? "gt" : "contains";
        return next;
      }),
    );

  const save = async () => {
    const payloadConditions = conditions
      .filter((c) => c.value.trim())
      .map((c) => ({
        field: c.field,
        operator: c.operator,
        value: c.field === "amount" ? parseMoneyInput(latinDigits(c.value), workspace.baseCurrency) : c.value.trim(),
      }));
    if (!payloadConditions.length) return toast.error(t("settingsDetail.conditionRequired"));
    if (payloadConditions.some((c) => c.value === null)) return toast.error(t("integrations.connectionForm.enterANumber"));
    // Actions this form has no field for (type, account, note…) stay as they are.
    const { categoryId: _category, projectId: _project, requireReview: _review, ignore: _ignore, ...otherActions } = rule?.actions ?? {};
    const actions = {
      ...otherActions,
      ...(categoryId !== NONE ? { categoryId } : {}),
      ...(projectId !== NONE ? { projectId } : {}),
      ...(requireReview ? { requireReview: true } : {}),
      ...(ignore ? { ignore: true } : {}),
    };
    setBusy(true);
    try {
      const body = {
        name: name.trim() || "Untitled rule",
        priority: Number(latinDigits(priority)) || 100,
        match,
        conditions: payloadConditions,
        actions,
        stopProcessing: stop,
        enabled: rule?.enabled ?? true,
      };
      if (rule) await clientApi(`/rules/${rule.id}`, { method: "PUT", body });
      else await clientApi("/rules", { method: "POST", body });
      toast.success(rule ? t("settingsDetail.ruleUpdated") : t("settingsDetail.ruleCreated"));
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{rule ? t("settingsDetail.editRule") : t("settingsDetail.newRule")}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="space-y-4">
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <div className="space-y-1">
              <Label htmlFor="rule-name">{t("settingsDetail.name")}</Label>
              <Input id="rule-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("settingsDetail.ruleNameExample")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rule-priority">{t("settingsDetail.priority")}</Label>
              <Input id="rule-priority" inputMode="numeric" value={priority} onChange={(e) => setPriority(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm">
              {t("settingsDetail.ruleConditions")}
              <Select value={match} onValueChange={(v) => typeof v === "string" && setMatch(v as "all" | "any")}>
                <SelectTrigger size="sm" className="w-auto">
                  <SelectValue>{match === "all" ? t("settingsDetail.matchAll") : t("settingsDetail.matchAny")}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("settingsDetail.matchAll")}</SelectItem>
                  <SelectItem value="any">{t("settingsDetail.matchAny")}</SelectItem>
                </SelectContent>
              </Select>
              {t("settingsDetail.ruleConditionsSuffix")}
            </div>
            {conditions.map((condition, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: condition rows have no identity; every field is controlled from state
              <div key={index} className="grid grid-cols-[7rem_9rem_1fr_auto] items-center gap-2">
                <Select value={condition.field} onValueChange={(v) => typeof v === "string" && setCondition(index, { field: v, value: "" })}>
                  <SelectTrigger size="sm">
                    <SelectValue>{t(FIELDS.find((f) => f.value === condition.field)?.label ?? "settingsDetail.merchant")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {FIELDS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>
                        {t(f.label)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={condition.operator} onValueChange={(v) => typeof v === "string" && setCondition(index, { operator: v })}>
                  <SelectTrigger size="sm">
                    <SelectValue>
                      {t([...TEXT_OPERATORS, ...NUMBER_OPERATORS].find((o) => o.value === condition.operator)?.label ?? "settingsDetail.contains")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(condition.field === "amount" ? NUMBER_OPERATORS : TEXT_OPERATORS).map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {t(o.label)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {condition.field === "account" ? (
                  <Select value={condition.value || null} onValueChange={(v) => typeof v === "string" && setCondition(index, { value: v })}>
                    <SelectTrigger size="sm">
                      <SelectValue>{accounts.find((a) => a.id === condition.value)?.name ?? t("settingsDetail.choose")}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    size="sm"
                    value={condition.value}
                    inputMode={condition.field === "amount" ? "decimal" : undefined}
                    placeholder={
                      condition.field === "amount"
                        ? t("settingsDetail.amountCurrency", { currency: isolateText(workspace.baseCurrency) })
                        : t("settingsDetail.text")
                    }
                    onChange={(e) => setCondition(index, { value: e.target.value })}
                  />
                )}
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t("settingsDetail.removeCondition")}
                  disabled={conditions.length === 1}
                  onClick={() => setConditions((list) => list.filter((_, i) => i !== index))}
                >
                  <X />
                </Button>
              </div>
            ))}
            <Button size="xs" variant="outline" onClick={() => setConditions((list) => [...list, { field: "description", operator: "contains", value: "" }])}>
              <Plus className="size-3" /> {t("settingsDetail.condition")}
            </Button>
          </div>
          <div className="space-y-2">
            <p className="text-sm">{t("settingsDetail.ruleThen")}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Select value={categoryId} onValueChange={(v) => typeof v === "string" && setCategoryId(v)}>
                <SelectTrigger size="sm">
                  <SelectValue>{categories.find((c) => c.id === categoryId)?.name ?? t("settingsDetail.keepCategory")}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("settingsDetail.keepCategory")}</SelectItem>
                  {categories
                    .filter((c) => !c.archived)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.kind === "income" ? "↓ " : ""}
                        {c.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {isBusiness && (
                <Select value={projectId} onValueChange={(v) => typeof v === "string" && setProjectId(v)}>
                  <SelectTrigger size="sm">
                    <SelectValue>{projects.find((p) => p.id === projectId)?.name ?? t("settingsDetail.keepProject")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("settingsDetail.keepProject")}</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={requireReview} onCheckedChange={setRequireReview} /> {t("settingsDetail.confirmPosting")}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={ignore} onCheckedChange={setIgnore} /> {t("settingsDetail.skipImport")}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={stop} onCheckedChange={setStop} /> {t("settingsDetail.stopRules")}
            </label>
          </div>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t("settingsDetail.cancel")}
          </Button>
          <Button size="sm" loading={busy} onClick={() => void save()}>
            {t("settingsDetail.saveRule")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}

function RuleTestDialog({
  open,
  onOpenChange,
  rules,
  describe,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rules: Rule[];
  describe: (rule: Rule) => { conditions: string; actions: string };
}) {
  const { t } = useLocale();
  const { workspace } = useApp();
  const [merchant, setMerchant] = useState("");
  const [amount, setAmount] = useState("");
  const [result, setResult] = useState<{ matchedRuleIds: string[] } | null>(null);

  const run = async () => {
    const minor = amount.trim() ? parseMoneyInput(latinDigits(amount), workspace.baseCurrency) : undefined;
    if (minor === null) return toast.error(t("integrations.connectionForm.enterANumber"));
    try {
      setResult(
        await clientApi<{ matchedRuleIds: string[] }>("/rules/test", {
          method: "POST",
          body: {
            merchant: merchant || undefined,
            description: merchant || undefined,
            amount: minor,
          },
        }),
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settingsDetail.testRules")}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="space-y-3">
          <div className="grid grid-cols-[1fr_8rem] gap-2">
            <Input placeholder={t("settingsDetail.merchantExample")} value={merchant} onChange={(e) => setMerchant(e.target.value)} />
            <Input placeholder={t("settingsDetail.amount")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <Button size="sm" onClick={() => void run()}>
            {t("settingsDetail.run")}
          </Button>
          {result &&
            (result.matchedRuleIds.length ? (
              <ul className="space-y-1 text-sm">
                {result.matchedRuleIds.map((ruleId) => {
                  const rule = rules.find((r) => r.id === ruleId);
                  return rule ? (
                    <li key={ruleId} className="rounded-lg bg-muted/50 px-3 py-2">
                      <span className="font-medium">{rule.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        <span className="inline-block rtl:rotate-180">→</span> {describe(rule).actions}
                      </span>
                    </li>
                  ) : null;
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("settingsDetail.noRuleMatches")}</p>
            ))}
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}
