"use client";

import { latinDigitsLocale, minorToInput } from "@financeos/core";
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Flame, FolderKanban, Hourglass, Plus, Repeat, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyState, ProgressBar, StatCard, StatusBadge } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, KindSelect, MoneyInput, toMinor, useRefresh } from "@/components/wealth/shared";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Project } from "@/lib/api/types";
import type { ProjectOverview, ProjectOverviewRow } from "@/lib/api/types/business";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { drillHref } from "./drill";
import { RangeSelect } from "./range-select";

function Money({ value, href, className }: { value: number; href?: string; className?: string }) {
  const { money } = useApp();
  const text = <span className={cn("tabular-nums", className)}>{money(value)}</span>;
  return href ? (
    <Link href={href} className="hover:underline underline-offset-4">
      {text}
    </Link>
  ) : (
    text
  );
}

function ProjectCard({ row }: { row: ProjectOverviewRow }) {
  const { money } = useApp();
  const { t, locale } = useLocale();
  const { project, actual, estimated } = row;
  const net = actual.netContribution;
  const utilization = actual.budget?.utilization ?? null;
  const used =
    utilization === null ? "—" : new Intl.NumberFormat(latinDigitsLocale(locale), { style: "percent", maximumFractionDigits: 1 }).format(utilization / 100);
  return (
    <Link
      href={`/business/projects/${project.id}`}
      className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/20 hover:bg-accent/30"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p dir="auto" className="truncate text-sm font-medium">
            {project.name}
          </p>
          <p dir="auto" className="truncate text-xs text-muted-foreground">
            {[project.code, project.isDefault ? t("business.projects.defaultProject") : null].filter(Boolean).join(" · ") || " "}
          </p>
        </div>
        {project.status !== "active" && (
          <StatusBadge status={project.status === "completed" ? "paid" : "paused"} label={t(`business.projects.${project.status}`)} />
        )}
      </div>
      <div className="grid grid-cols-3 gap-2 text-sm">
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">{t("business.projects.revenue")}</p>
          <Money value={actual.revenue.amount} className="text-money-in" />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">{t("business.projects.cost")}</p>
          <Money value={actual.cost.amount} />
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-muted-foreground">{t("business.projects.net")}</p>
          <span className={cn("tabular-nums", net < 0 && "text-red-600 dark:text-red-400")}>{money(net, undefined, { signed: true })}</span>
        </div>
      </div>
      {actual.budget && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">
              {t("business.projects.budgetAmount", { amount: money(actual.budget.amount, undefined, { compact: true }) })}
            </span>
            <span className="tabular-nums">{t("business.projects.budgetUsed", { percent: used })}</span>
          </div>
          <ProgressBar value={utilization ?? 0} tone={(utilization ?? 0) > 100 ? "danger" : (utilization ?? 0) > 80 ? "warn" : "good"} />
        </div>
      )}
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Flame className="size-3" /> {t("business.projects.monthlyBurn", { amount: money(actual.monthlyBurn) })}
          {estimated.runwayMonths !== null && (
            <>
              {" · "}
              <Hourglass className="size-3" />{" "}
              {t("business.projects.runway", { months: new Intl.NumberFormat(latinDigitsLocale(locale)).format(estimated.runwayMonths) })}
            </>
          )}
        </span>
        <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
          {t("business.projects.open")}{" "}
          <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

export function ProjectsView({ overview, preset }: { overview: ProjectOverview; preset: string }) {
  const { money, canWrite } = useApp();
  const { t } = useLocale();
  const [creating, setCreating] = useState(false);
  const { totals } = overview;

  if (overview.projects.length === 0) {
    return (
      <>
        <EmptyState
          icon={FolderKanban}
          title={t("business.projects.emptyTitle")}
          description={t("business.projects.emptyDescription")}
          action={
            canWrite ? (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus className="size-3.5" /> {t("business.projects.newProject")}
              </Button>
            ) : undefined
          }
        />
        <ProjectFormDialog open={creating} onOpenChange={setCreating} />
      </>
    );
  }

  return (
    <div className="space-y-4">
      <RangeSelect preset={preset} fallback="all_time" range={overview.range} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={ArrowDownLeft}
          label={t("business.projects.revenue")}
          value={money(totals.revenue)}
          hint={t("business.projects.actualRevenue")}
          tone="good"
        />
        <StatCard
          icon={ArrowUpRight}
          label={t("business.projects.cost")}
          value={money(totals.cost)}
          hint={t("business.projects.recentBurn", { amount: money(totals.monthlyBurn) })}
        />
        <StatCard
          icon={TrendingUp}
          label={t("business.projects.netContribution")}
          value={money(totals.netContribution, undefined, { signed: true })}
          tone={totals.netContribution < 0 ? "danger" : "good"}
        />
        <StatCard
          icon={Repeat}
          label={t("business.projects.recurringCosts")}
          value={t("business.projects.perMonth", { amount: money(totals.recurringMonthlyCost) })}
          hint={t("business.projects.scheduled")}
          href="/commitments"
        />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {overview.projects.map((row) => (
          <ProjectCard key={row.project.id} row={row} />
        ))}
        {(overview.unassigned.revenue.amount !== 0 || overview.unassigned.cost.amount !== 0) && (
          <div className="flex flex-col gap-2 rounded-xl border border-dashed border-border p-4">
            <p className="text-sm font-medium">{t("business.projects.unassigned")}</p>
            <p className="text-xs text-muted-foreground">{t("business.projects.unassignedHint")}</p>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <p className="text-[11px] text-muted-foreground">{t("business.projects.revenue")}</p>
                <Money value={overview.unassigned.revenue.amount} href={drillHref(overview.unassigned.revenue.drill)} />
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">{t("business.projects.cost")}</p>
                <Money value={overview.unassigned.cost.amount} href={drillHref(overview.unassigned.cost.drill)} />
              </div>
            </div>
          </div>
        )}
      </div>
      <ProjectFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}

export function NewProjectButton() {
  const { canWrite } = useApp();
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <>
      <Button size="xs" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t("business.projects.newProject")}
      </Button>
      <ProjectFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export function ProjectFormDialog({ open, onOpenChange, project }: { open: boolean; onOpenChange: (open: boolean) => void; project?: Project | null }) {
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const { workspace } = useApp();
  const { t } = useLocale();
  const statusLabels = {
    active: t("business.projects.active"),
    paused: t("business.projects.paused"),
    completed: t("business.projects.completed"),
    archived: t("business.projects.archived"),
  };
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<Project["status"]>("active");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [budget, setBudget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setName(project?.name ?? "");
    setCode(project?.code ?? "");
    setStatus(project?.status ?? "active");
    setDescription(project?.description ?? "");
    setStartDate(project?.startDate ?? "");
    setEndDate(project?.endDate ?? "");
    setBudget(project?.budgetAmount ? minorToInput(project.budgetAmount, workspace.baseCurrency) : "");
  }, [open, project, workspace.baseCurrency]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const budgetMinor = budget ? toMinor(budget, workspace.baseCurrency) : null;
    if (budget && budgetMinor === null) return setError(t("business.projects.invalidBudget"));
    if (startDate && endDate && endDate < startDate) return setError(t("business.projects.invalidDates"));
    const body = {
      name: name.trim(),
      code: code.trim() || null,
      status,
      description: description.trim() || null,
      startDate: startDate || null,
      endDate: endDate || null,
      budgetAmount: budgetMinor,
    };
    setSaving(true);
    try {
      if (project) {
        await clientApi(`/projects/${project.id}`, { method: "PATCH", body });
        toast.success(t("business.projects.updated"));
        refresh("/projects");
      } else {
        const created = await clientApi<Project>("/projects", {
          method: "POST",
          body,
        });
        toast.success(t("business.projects.created"), {
          description: t("business.projects.createdHint"),
        });
        refresh("/projects");
        router.push(`/business/projects/${created.id}`);
      }
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{project ? t("business.projects.edit", { name: `\u2068${project.name}\u2069` }) : t("business.projects.newProject")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
              <Field label={t("business.projects.name")} htmlFor={`${id}-name`}>
                <Input
                  id={`${id}-name`}
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("business.projects.namePlaceholder")}
                />
              </Field>
              <Field label={t("business.projects.code")} htmlFor={`${id}-code`}>
                <Input
                  id={`${id}-code`}
                  maxLength={16}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder={t("business.projects.codePlaceholder")}
                />
              </Field>
            </div>
            <Field label={t("business.projects.status")} htmlFor={`${id}-status`}>
              <KindSelect id={`${id}-status`} value={status} onChange={setStatus} labels={statusLabels} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("business.projects.start")} htmlFor={`${id}-start`}>
                <Input id={`${id}-start`} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
              <Field label={t("business.projects.end")} htmlFor={`${id}-end`}>
                <Input id={`${id}-end`} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </Field>
            </div>
            <Field label={t("business.projects.lifetimeBudget")} htmlFor={`${id}-budget`} hint={t("business.projects.budgetHint")}>
              <MoneyInput
                id={`${id}-budget`}
                value={budget}
                onChange={setBudget}
                currency={workspace.baseCurrency}
                placeholder={t("business.projects.optional")}
              />
            </Field>
            <Field label={t("business.projects.description")} htmlFor={`${id}-description`}>
              <Textarea id={`${id}-description`} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {project ? t("common.actions.save") : t("business.projects.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
