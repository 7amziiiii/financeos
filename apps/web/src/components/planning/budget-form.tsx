"use client";

import { minorToInput, parseMoneyInput, startOfMonth, today } from "@financeos/core";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { BudgetPeriod, BudgetView } from "@/lib/api/types/planning";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { categoryOptions, Field, FormError, fromOption, NONE, OptionSelect, projectOptions, useCatalog } from "./shared";

type Scope = "workspace" | "category" | "project" | "category_project";

export function BudgetFormDialog({
  open,
  onOpenChange,
  budget,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  budget?: BudgetView | null;
  onSaved?: (id: string) => void;
}) {
  const id = useId();
  const { t } = useLocale();
  const router = useRouter();
  const { workspace, isBusiness } = useApp();
  const { categories, projects } = useCatalog({ projects: isBusiness });
  const [name, setName] = useState("");
  const [scope, setScope] = useState<Scope>("category");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [period, setPeriod] = useState<BudgetPeriod>("monthly");
  const [amount, setAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [threshold, setThreshold] = useState("80");
  const [active, setActive] = useState(true);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const b = budget;
    setError(null);
    setName(b?.name ?? "");
    setScope(b?.scope ?? "category");
    setCategoryId(b?.categoryId ?? null);
    setProjectId(b?.projectId ?? null);
    setPeriod(b?.period ?? "monthly");
    setAmount(b ? minorToInput(b.amount, workspace.baseCurrency) : "");
    setStartDate(b?.startDate ?? startOfMonth(today(workspace.timezone)));
    setEndDate(b?.endDate ?? "");
    setThreshold(String(b?.alertThreshold ?? 80));
    setActive(b?.active ?? true);
    setNotes(b?.notes ?? "");
  }, [open, budget, workspace.baseCurrency, workspace.timezone]);

  const usesCategory = scope === "category" || scope === "category_project";
  const usesProject = scope === "project" || scope === "category_project";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const amountMinor = parseMoneyInput(amount, workspace.baseCurrency);
    if (!amountMinor) return setError(t("planning.budget.invalidAmount"));
    if (usesCategory && !categoryId) return setError(t("planning.budget.chooseCategoryError"));
    if (usesProject && !projectId) return setError(t("planning.budget.chooseProjectError"));
    const alertThreshold = Number(threshold);
    if (!Number.isInteger(alertThreshold) || alertThreshold < 1 || alertThreshold > 200) return setError(t("planning.budget.invalidThreshold"));
    const category = usesCategory ? categories.find((c) => c.id === categoryId) : null;
    const project = usesProject ? projects.find((p) => p.id === projectId) : null;
    const body = {
      name: name.trim() || [category?.name, project?.name].filter(Boolean).join(" · ") || t("planning.budget.allSpending"),
      period,
      amount: amountMinor,
      categoryId: usesCategory ? categoryId : null,
      projectId: usesProject ? projectId : null,
      startDate,
      endDate: endDate || null,
      alertThreshold,
      notes: notes.trim() || null,
      ...(budget ? { active } : {}),
    };
    setSaving(true);
    try {
      const saved = budget
        ? await clientApi<{ id: string }>(`/budgets/${budget.id}`, { method: "PATCH", body })
        : await clientApi<{ id: string }>("/budgets", { method: "POST", body });
      toast.success(budget ? t("planning.budget.updated") : t("planning.budget.created"));
      invalidateApiCache("/budgets");
      onOpenChange(false);
      onSaved?.(saved.id);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const scopes: Array<{ value: Scope; label: string }> = [
    { value: "category", label: t("planning.budget.scopeCategory") },
    { value: "workspace", label: t("planning.budget.scopeWorkspace") },
    ...(isBusiness
      ? [
          { value: "project" as const, label: t("planning.budget.scopeProject") },
          { value: "category_project" as const, label: t("planning.budget.scopeCategoryProject") },
        ]
      : []),
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{budget ? t("planning.budget.edit", { name: budget.name }) : t("planning.budget.create")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-4">
            <Field label={t("planning.budget.covers")} htmlFor={`${id}-scope`}>
              <OptionSelect
                id={`${id}-scope`}
                value={scope}
                onChange={(v) => setScope(v as Scope)}
                options={scopes}
                placeholder={t("planning.budget.scopePlaceholder")}
              />
            </Field>
            {usesCategory && (
              <Field label={t("planning.budget.category")} htmlFor={`${id}-category`} hint={t("planning.budget.categoryHint")}>
                <OptionSelect
                  id={`${id}-category`}
                  value={categoryId ?? NONE}
                  onChange={(v) => setCategoryId(fromOption(v))}
                  options={categoryOptions(categories, "expense", t("planning.budget.categoryPlaceholder"))}
                  placeholder={t("planning.budget.categoryPlaceholder")}
                />
              </Field>
            )}
            {usesProject && (
              <Field label={t("planning.budget.project")} htmlFor={`${id}-project`}>
                <OptionSelect
                  id={`${id}-project`}
                  value={projectId ?? NONE}
                  onChange={(v) => setProjectId(fromOption(v))}
                  options={projectOptions(projects, t("planning.budget.projectPlaceholder"))}
                  placeholder={t("planning.budget.projectPlaceholder")}
                />
              </Field>
            )}
            <Field label={t("planning.budget.name")} htmlFor={`${id}-name`} hint={t("planning.budget.nameHint")}>
              <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("planning.budget.namePlaceholder")} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("planning.budget.period")} htmlFor={`${id}-period`}>
                <OptionSelect
                  id={`${id}-period`}
                  value={period}
                  onChange={(v) => setPeriod(v as BudgetPeriod)}
                  options={[
                    { value: "monthly", label: t("planning.budget.monthly") },
                    { value: "quarterly", label: t("planning.budget.quarterly") },
                    { value: "yearly", label: t("planning.budget.yearly") },
                    { value: "total", label: t("planning.budget.total") },
                  ]}
                  placeholder={t("planning.budget.periodPlaceholder")}
                />
              </Field>
              <Field
                label={t("planning.budget.amount", { currency: workspace.baseCurrency })}
                htmlFor={`${id}-amount`}
                hint={
                  period === "total"
                    ? t("planning.budget.totalHint")
                    : t(
                        period === "monthly"
                          ? "planningUi.budgetFormScreen.perMonth"
                          : period === "quarterly"
                            ? "planningUi.budgetFormScreen.perQuarter"
                            : "planningUi.budgetFormScreen.perYear",
                      )
                }
              >
                <Input id={`${id}-amount`} inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular-nums" />
              </Field>
              <Field label={t("planning.budget.starts")} htmlFor={`${id}-start`}>
                <Input id={`${id}-start`} type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
              <Field
                label={t("planning.budget.ends")}
                htmlFor={`${id}-end`}
                hint={period === "total" ? t("planning.budget.optionalOpen") : t("planning.budget.optional")}
              >
                <Input id={`${id}-end`} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </Field>
            </div>
            <Field label={t("planning.budget.warnAt")} htmlFor={`${id}-threshold`} hint={t("planning.budget.warnHint")}>
              <div className="flex items-center gap-2">
                <Input
                  id={`${id}-threshold`}
                  inputMode="numeric"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value.replace(/\D/g, ""))}
                  className="w-20 tabular-nums"
                />
                <span className="text-sm text-muted-foreground">%</span>
              </div>
            </Field>
            {budget && (
              <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
                <span>
                  {t("planning.budget.active")}
                  <span className="block text-xs text-muted-foreground">{t("planning.budget.inactiveHelp")}</span>
                </span>
                <Switch checked={active} onCheckedChange={setActive} />
              </label>
            )}
            <Field label={t("planning.budget.notes")} htmlFor={`${id}-notes`}>
              <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <FormError message={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("planning.budget.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {budget ? t("planning.budget.save") : t("planning.budget.createAction")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
