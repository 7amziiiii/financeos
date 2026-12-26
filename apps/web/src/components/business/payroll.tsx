"use client";

import { formatDay, formatMonth, minorToInput, today } from "@financeos/core";
import { Briefcase, CalendarDays, Check, CircleAlert, Pencil, Plus, Send, Trash2, Undo2, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { type Attachment, AttachmentField, discardNewAttachments } from "@/components/app/attachment-field";
import { EmptyNote, EmptyState, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  AccountSelect,
  ConfirmDialog,
  CurrencySelect,
  Field,
  FormError,
  KindSelect,
  MoneyInput,
  ParamTabs,
  ProjectSelect,
  SwitchRow,
  toMinor,
  useRefresh,
} from "@/components/wealth/shared";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Employee, EmployeeDetail, EmployeeList, EmploymentType, PayrollItem, PayrollRun, PayrollRunDetail } from "@/lib/api/types/business";
import { cn } from "@/lib/cn";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";
import { currencyLock, itemEdits, markRow } from "./payroll-edits";

type Translate = ReturnType<typeof useLocale>["t"];

function employmentLabels(t: Translate): Record<EmploymentType, string> {
  return {
    full_time: t("businessUi.payroll.employmentFullTime"),
    part_time: t("businessUi.payroll.employmentPartTime"),
    contractor: t("businessUi.payroll.employmentContractor"),
    intern: t("businessUi.payroll.employmentIntern"),
  };
}

/** "1st of the month" in English; the Arabic wording is the same for every day. */
const PAY_DAY_KEYS = {
  one: "businessUi.payroll.payDayOrdinal.one",
  two: "businessUi.payroll.payDayOrdinal.two",
  few: "businessUi.payroll.payDayOrdinal.few",
  other: "businessUi.payroll.payDayOrdinal.other",
} as const;

function ordinal(t: Translate, locale: string, day: number) {
  const category = locale === "en" ? new Intl.PluralRules("en", { type: "ordinal" }).select(day) : "other";
  const key = PAY_DAY_KEYS[category as keyof typeof PAY_DAY_KEYS] ?? PAY_DAY_KEYS.other;
  return t(key, { day });
}

/** Payroll in a personal workspace: say where it lives instead of failing. */
export function PayrollUnavailable() {
  const { t } = useLocale();
  return (
    <EmptyState
      icon={Users}
      title={t("businessUi.payroll.unavailableTitle")}
      description={t("businessUi.payroll.unavailableDescription")}
      action={
        <Button size="sm" variant="outline" render={<Link href="/settings/workspace" />}>
          {t("businessUi.payroll.workspaceSettings")}
        </Button>
      }
    />
  );
}

export function PayrollView({ tab, employees, runs, run }: { tab: string; employees: EmployeeList; runs: PayrollRun[]; run: PayrollRunDetail | null }) {
  const { t } = useLocale();
  return (
    <div className="space-y-4">
      <ParamTabs
        param="tab"
        label={t("businessUi.payroll.tabsLabel")}
        value={tab}
        clear={["run"]}
        options={[
          {
            value: "employees",
            label: t("businessUi.payroll.tabEmployees"),
            count: employees.totals.activeCount,
          },
          { value: "runs", label: t("businessUi.payroll.tabRuns"), count: runs.length },
        ]}
      />
      {tab === "runs" ? <RunsTab runs={runs} run={run} hasEmployees={employees.totals.activeCount > 0} /> : <EmployeesTab employees={employees} />}
    </div>
  );
}

// ---------------------------------------------------------------- employees

/** One project's people: who it pays, and a way into the monthly run (which covers every project). */
export function ProjectPayroll({ employees, projectId }: { employees: EmployeeList; projectId: string }) {
  const { t } = useLocale();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <span>{t("businessUi.payroll.projectNote")}</span>
        <Button size="xs" variant="outline" render={<Link href="/business/payroll?tab=runs" />}>
          <Send className="size-3.5" /> {t("businessUi.payroll.runMonthly")}
        </Button>
      </div>
      <EmployeesTab employees={employees} projectId={projectId} />
    </div>
  );
}

function EmployeesTab({ employees, projectId }: { employees: EmployeeList; projectId?: string }) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const [editing, setEditing] = useState<Employee | null>(null);
  const [viewing, setViewing] = useState<Employee | null>(null);
  const [creating, setCreating] = useState(false);
  const { items, totals } = employees;
  const labels = employmentLabels(t);

  if (!items.length) {
    return (
      <>
        <EmptyState
          icon={Users}
          title={projectId ? t("businessUi.payroll.noOneOnProject") : t("businessUi.payroll.addPeopleTitle")}
          description={projectId ? t("businessUi.payroll.projectEmptyDescription") : t("businessUi.payroll.emptyDescription")}
          action={
            canWrite ? (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus className="size-3.5" /> {t("businessUi.payroll.addEmployee")}
              </Button>
            ) : undefined
          }
        />
        <EmployeeFormDialog open={creating} onOpenChange={setCreating} defaultProjectId={projectId} />
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Users}
          label={t("businessUi.payroll.activeEmployees")}
          value={String(totals.activeCount)}
          hint={t("businessUi.payroll.inactiveCount", { count: items.length - totals.activeCount })}
        />
        {totals.monthlySalaryByCurrency.map((row) => (
          <StatCard
            key={row.currency}
            icon={Wallet}
            label={t("businessUi.payroll.monthlySalaries", { currency: row.currency })}
            value={money(row.monthlySalary, row.currency)}
            hint={t("businessUi.payroll.peopleGross", { count: row.count })}
          />
        ))}
        {canWrite && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="flex min-h-20 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:bg-accent/40 hover:text-foreground"
          >
            <Plus className="size-4" /> {t("businessUi.payroll.addEmployee")}
          </button>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
              <th>{t("businessUi.payroll.employee")}</th>
              <th className="text-end!">{t("businessUi.payroll.monthlySalary")}</th>
              <th className="hidden md:table-cell">{t("businessUi.payroll.payDay")}</th>
              {!projectId && <th className="hidden lg:table-cell">{t("businessUi.payroll.project")}</th>}
              <th className="hidden lg:table-cell">{t("businessUi.payroll.paidFrom")}</th>
              <th className="hidden w-24 sm:table-cell">{t("businessUi.payroll.status")}</th>
              {canWrite && <th className="w-12" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((e) => (
              <tr
                key={e.id}
                onClick={() => setViewing(e)}
                className={cn(
                  "cursor-pointer transition-colors hover:bg-accent/40 [&>td]:px-3 [&>td]:py-2",
                  e.status === "inactive" && "text-muted-foreground",
                )}
              >
                <td className="min-w-0">
                  <button type="button" className="block max-w-full truncate text-start font-medium hover:underline underline-offset-4">
                    {e.name}
                  </button>
                  <span className="block truncate text-xs text-muted-foreground">{[e.title, labels[e.employmentType]].filter(Boolean).join(" · ")}</span>
                </td>
                <td className="text-end tabular-nums">{money(e.salary, e.currency)}</td>
                <td className="hidden text-xs md:table-cell">{ordinal(t, locale, e.payDay)}</td>
                {!projectId && <td className="hidden text-xs lg:table-cell">{e.projectName ?? "—"}</td>}
                <td className="hidden text-xs lg:table-cell">
                  {e.accountName ?? <span className="text-amber-600 dark:text-amber-400">{t("businessUi.payroll.notSet")}</span>}
                </td>
                <td className="hidden sm:table-cell">
                  <StatusBadge
                    status={e.status === "active" ? "active" : "cancelled"}
                    label={t(e.status === "active" ? "businessUi.payroll.active" : "businessUi.payroll.inactive")}
                  />
                </td>
                {canWrite && (
                  <td className="text-end">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t("businessUi.payroll.editEmployee", { name: e.name })}
                      onClick={(event) => {
                        event.stopPropagation();
                        setEditing(e);
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <EmployeeFormDialog open={creating} onOpenChange={setCreating} defaultProjectId={projectId} />
      <EmployeeFormDialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)} employee={editing} />
      <EmployeeSalaryDialog
        employee={viewing}
        onOpenChange={(open) => !open && setViewing(null)}
        onEdit={(employee) => {
          setViewing(null);
          setEditing(employee);
        }}
      />
    </div>
  );
}

export function EmployeeFormDialog({
  open,
  onOpenChange,
  employee,
  defaultProjectId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  /** A new employee starts on this project. */
  defaultProjectId?: string;
}) {
  const id = useId();
  const refresh = useRefresh();
  const { workspace } = useApp();
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [employmentType, setEmploymentType] = useState<EmploymentType>("full_time");
  const [salary, setSalary] = useState("");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [payDay, setPayDay] = useState("1");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<"active" | "inactive">("active");
  const [notes, setNotes] = useState("");
  const [commitment, setCommitment] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const detail = useApi<EmployeeDetail>(open && employee ? `/payroll/employees/${employee.id}` : null);
  const currencyState = currencyLock(employee?.id ?? null, detail);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setName(employee?.name ?? "");
    setTitle(employee?.title ?? "");
    setEmploymentType(employee?.employmentType ?? "full_time");
    setSalary(employee ? minorToInput(employee.salary, employee.currency) : "");
    setCurrency(employee?.currency ?? workspace.baseCurrency);
    setPayDay(String(employee?.payDay ?? 1));
    setProjectId(employee ? employee.defaultProjectId : (defaultProjectId ?? null));
    setAccountId(employee?.accountId ?? null);
    setStartDate(employee?.startDate ?? "");
    setEndDate(employee?.endDate ?? "");
    setStatus(employee?.status ?? "active");
    setNotes(employee?.notes ?? "");
    setCommitment(false);
  }, [open, employee, defaultProjectId, workspace.baseCurrency]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const salaryMinor = toMinor(salary, currency);
    if (!salaryMinor) return setError(t("businessUi.payroll.enterSalary"));
    const day = Number(payDay);
    if (!Number.isInteger(day) || day < 1 || day > 28) return setError(t("businessUi.payroll.payDayRange"));
    const body = {
      name: name.trim(),
      title: title.trim() || null,
      employmentType,
      salary: salaryMinor,
      currency,
      payDay: day,
      defaultProjectId: projectId,
      accountId,
      startDate: startDate || null,
      endDate: endDate || null,
      notes: notes.trim() || null,
    };
    setSaving(true);
    try {
      if (employee) {
        await clientApi(`/payroll/employees/${employee.id}`, {
          method: "PATCH",
          body: { ...body, status },
        });
        toast.success(t("businessUi.payroll.employeeUpdated"), {
          description: t("businessUi.payroll.employeeUpdatedHint"),
        });
      } else {
        await clientApi("/payroll/employees", {
          method: "POST",
          body: { ...body, createSalaryCommitment: commitment },
        });
        toast.success(t("businessUi.payroll.employeeAdded"), {
          description: commitment ? t("businessUi.payroll.employeeAddedHint") : undefined,
        });
      }
      refresh();
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!employee) return;
    try {
      const result = await clientApi<{
        deleted?: boolean;
        deactivated?: boolean;
      }>(`/payroll/employees/${employee.id}`, { method: "DELETE" });
      toast.success(result.deleted ? t("businessUi.payroll.employeeRemoved") : t("businessUi.payroll.employeeMarkedInactive"));
      refresh();
      onOpenChange(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const labels = employmentLabels(t);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{employee ? t("businessUi.payroll.editEmployee", { name: employee.name }) : t("businessUi.payroll.addEmployee")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("businessUi.payroll.name")} htmlFor={`${id}-name`}>
                <Input id={`${id}-name`} required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label={t("businessUi.payroll.role")} htmlFor={`${id}-title`}>
                <Input id={`${id}-title`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("businessUi.payroll.rolePlaceholder")} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("businessUi.payroll.type")} htmlFor={`${id}-type`}>
                <KindSelect id={`${id}-type`} value={employmentType} onChange={setEmploymentType} labels={labels} />
              </Field>
              {employee ? (
                <Field label={t("businessUi.payroll.status")} htmlFor={`${id}-status`}>
                  <KindSelect
                    id={`${id}-status`}
                    value={status}
                    onChange={setStatus}
                    labels={{ active: t("businessUi.payroll.active"), inactive: t("businessUi.payroll.inactive") }}
                  />
                </Field>
              ) : (
                <Field label={t("businessUi.payroll.payDay")} htmlFor={`${id}-payday`}>
                  <Input id={`${id}-payday`} type="number" min={1} max={28} value={payDay} onChange={(e) => setPayDay(e.target.value)} />
                </Field>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("businessUi.payroll.monthlyGrossSalary")} htmlFor={`${id}-salary`}>
                <MoneyInput id={`${id}-salary`} value={salary} onChange={setSalary} currency={currency} required />
              </Field>
              <Field
                label={t("businessUi.payroll.currency")}
                htmlFor={`${id}-currency`}
                hint={currencyState.hasSalaries ? t("businessUi.payroll.currencyFixedHint") : undefined}
              >
                <CurrencySelect id={`${id}-currency`} value={currency} onChange={setCurrency} disabled={currencyState.locked} />
              </Field>
            </div>
            {employee && (
              <Field label={t("businessUi.payroll.payDay")} htmlFor={`${id}-payday2`}>
                <Input id={`${id}-payday2`} type="number" min={1} max={28} value={payDay} onChange={(e) => setPayDay(e.target.value)} />
              </Field>
            )}
            <Field label={t("businessUi.payroll.paidFrom")} htmlFor={`${id}-account`} hint={t("businessUi.payroll.paidFromHint")}>
              <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} noneLabel={t("businessUi.payroll.chooseLater")} enabled={open} />
            </Field>
            <Field label={t("businessUi.payroll.costGoesToProject")} htmlFor={`${id}-project`}>
              <ProjectSelect id={`${id}-project`} value={projectId} onChange={setProjectId} enabled={open} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("businessUi.payroll.started")} htmlFor={`${id}-start`}>
                <Input id={`${id}-start`} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </Field>
              <Field label={t("businessUi.payroll.leaves")} htmlFor={`${id}-end`}>
                <Input id={`${id}-end`} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </Field>
            </div>
            {!employee && (
              <div className="rounded-lg border border-border px-3 py-2">
                <SwitchRow
                  id={`${id}-commitment`}
                  title={t("businessUi.payroll.addSalaryToCommitments")}
                  hint={t("businessUi.payroll.addSalaryToCommitmentsHint")}
                  checked={commitment}
                  onCheckedChange={setCommitment}
                />
              </div>
            )}
            <Field label={t("businessUi.payroll.notes")} htmlFor={`${id}-notes`}>
              <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            {employee && (
              <Button type="button" variant="ghost" size="sm" className="me-auto" onClick={() => setRemoving(true)}>
                <Trash2 className="size-3.5" /> {t("businessUi.payroll.remove")}
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {employee ? t("common.actions.save") : t("businessUi.payroll.addEmployee")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
      {employee && (
        <ConfirmDialog
          open={removing}
          onOpenChange={setRemoving}
          title={t("businessUi.payroll.removeEmployeeTitle", { name: employee.name })}
          description={t("businessUi.payroll.removeEmployeeDescription")}
          confirmLabel={t("businessUi.payroll.remove")}
          onConfirm={remove}
        />
      )}
    </Dialog>
  );
}

// --------------------------------------------------------------------- runs

function RunsTab({ runs, run, hasEmployees }: { runs: PayrollRun[]; run: PayrollRunDetail | null; hasEmployees: boolean }) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const select = (id: string) => router.push(`/business/payroll?tab=runs&run=${id}`, { scroll: false });

  if (!runs.length) {
    return (
      <>
        <EmptyState
          icon={CalendarDays}
          title={hasEmployees ? t("businessUi.payroll.runEmptyTitleHasEmployees") : t("businessUi.payroll.runEmptyTitleNoEmployees")}
          description={hasEmployees ? t("businessUi.payroll.runEmptyDescriptionHasEmployees") : t("businessUi.payroll.runEmptyDescriptionNoEmployees")}
          action={
            canWrite && hasEmployees ? (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus className="size-3.5" /> {t("businessUi.payroll.newPayrollRun")}
              </Button>
            ) : !hasEmployees ? (
              <Button size="sm" variant="outline" render={<Link href="/business/payroll" />}>
                {t("businessUi.payroll.goToEmployees")}
              </Button>
            ) : undefined
          }
        />
        <RunCreateDialog open={creating} onOpenChange={setCreating} onCreated={select} />
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)]">
        <Section
          title={t("businessUi.payroll.runs")}
          actions={
            canWrite ? (
              <Button size="xs" onClick={() => setCreating(true)}>
                <Plus className="size-3.5" /> {t("businessUi.payroll.newRun")}
              </Button>
            ) : undefined
          }
        >
          <ul className="divide-y divide-border">
            {runs.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => select(r.id)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2 text-start hover:bg-accent/50",
                    run?.id === r.id && "bg-accent/60",
                  )}
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{formatMonth(r.period, dateLocale)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {t("businessUi.payroll.peopleAndPayDate", { count: r.itemCount, date: formatDay(r.payDate, "short", dateLocale) })}
                    </span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block text-sm tabular-nums">{money(r.totals.net, r.currency)}</span>
                    <StatusBadge status={r.status === "posted" ? "posted" : "draft"} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
        {run ? <RunEditor run={run} /> : <EmptyNote>{t("businessUi.payroll.chooseRun")}</EmptyNote>}
      </div>
      <RunCreateDialog open={creating} onOpenChange={setCreating} onCreated={select} />
    </div>
  );
}

function RunCreateDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: (id: string) => void }) {
  const id = useId();
  const refresh = useRefresh();
  const { workspace } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const [period, setPeriod] = useState("");
  const [payDate, setPayDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const day = today(workspace.timezone);
    setPeriod(day.slice(0, 7));
    setPayDate(day);
    setError(null);
  }, [open, workspace.timezone]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(period)) return setError(t("businessUi.payroll.chooseMonth"));
    setSaving(true);
    setError(null);
    try {
      const run = await clientApi<PayrollRunDetail>("/payroll/runs", {
        method: "POST",
        body: { period, payDate },
      });
      toast.success(t("businessUi.payroll.draftCreated", { month: formatMonth(period, dateLocale) }), {
        description: t("businessUi.payroll.draftCreatedHint", { count: run.items.length }),
      });
      refresh();
      onOpenChange(false);
      onCreated(run.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full max-w-sm">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{t("businessUi.payroll.newPayrollRun")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("businessUi.payroll.newRunDescription")}</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("businessUi.payroll.month")} htmlFor={`${id}-period`}>
                <Input id={`${id}-period`} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} required />
              </Field>
              <Field label={t("businessUi.payroll.payDate")} htmlFor={`${id}-paydate`}>
                <Input id={`${id}-paydate`} type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required />
              </Field>
            </div>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {t("businessUi.payroll.draftRun")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

function RunEditor({ run }: { run: PayrollRunDetail }) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const router = useRouter();
  const refresh = useRefresh();
  const [confirm, setConfirm] = useState<"post" | "unpost" | "delete" | null>(null);
  const draft = run.status === "draft";
  const missingAccount = run.items.filter((item) => item.net > 0 && !item.accountId);
  const [unsavedRows, setUnsavedRows] = useState<ReadonlySet<string>>(new Set());
  const onUnsaved = useCallback((id: string, dirty: boolean) => setUnsavedRows((rows) => markRow(rows, id, dirty)), []);
  // Posting pays what is saved, so typed changes must be saved first.
  const unsaved = run.items.filter((item) => unsavedRows.has(item.id));

  const act = async (action: "post" | "unpost" | "delete") => {
    try {
      if (action === "delete") {
        await clientApi(`/payroll/runs/${run.id}`, { method: "DELETE" });
        toast.success(t("businessUi.payroll.draftDeleted"));
        router.push("/business/payroll?tab=runs");
      } else {
        await clientApi(`/payroll/runs/${run.id}/${action}`, {
          method: "POST",
        });
        toast.success(t(action === "post" ? "businessUi.payroll.payrollPosted" : "businessUi.payroll.payrollUnposted"), {
          description: t(action === "post" ? "businessUi.payroll.postedDescription" : "businessUi.payroll.unpostedDescription"),
        });
      }
      refresh("/transactions");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <Section
      title={t("businessUi.payroll.runTitle", { month: formatMonth(run.period, dateLocale) })}
      hint={t("businessUi.payroll.runHint", { date: formatDay(run.payDate, "medium", dateLocale), count: run.itemCount })}
      actions={<StatusBadge status={draft ? "draft" : "posted"} />}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs text-muted-foreground">
            {t("businessUi.payroll.netPay")}
            {run.totals.byCurrency.length > 1 ? t("businessUi.payroll.netPayInCurrency", { currency: run.currency }) : ""}
          </p>
          <p className="text-2xl font-semibold tabular-nums">{money(run.totals.net, run.currency)}</p>
          {run.totals.byCurrency.map((c) => (
            <p key={c.currency} className="text-xs text-muted-foreground tabular-nums">
              {t("businessUi.payroll.currencyBreakdown", {
                currency: c.currency,
                gross: money(c.gross, c.currency),
                deductions: money(c.deductions, c.currency),
                net: money(c.net, c.currency),
              })}
            </p>
          ))}
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            {draft ? (
              <>
                <Button size="sm" onClick={() => setConfirm("post")} disabled={missingAccount.length > 0 || unsaved.length > 0}>
                  <Send className="size-3.5" /> {t("businessUi.payroll.postPayroll")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm("delete")}>
                  <Trash2 className="size-3.5" /> {t("businessUi.payroll.deleteDraft")}
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  render={
                    <Link
                      href={`/transactions?period=all_time&ids=${run.items
                        .map((i) => i.transactionId)
                        .filter(Boolean)
                        .join(",")}`}
                    />
                  }
                >
                  {t("businessUi.payroll.viewExpenses")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirm("unpost")}>
                  <Undo2 className="size-3.5" /> {t("businessUi.payroll.unpost")}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      {draft && missingAccount.length > 0 && (
        <p className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <CircleAlert className="size-3.5 shrink-0" />{" "}
          {t("businessUi.payroll.chooseAccountBeforePosting", { names: missingAccount.map((i) => i.employeeName).join(locale === "ar-PS" ? "، " : ", ") })}
        </p>
      )}
      {draft && unsaved.length > 0 && (
        <p role="status" className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <CircleAlert className="size-3.5 shrink-0" />{" "}
          {t("businessUi.payroll.saveBeforePosting", { names: unsaved.map((i) => i.employeeName).join(locale === "ar-PS" ? "، " : ", ") })}
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
              <th>{t("businessUi.payroll.employee")}</th>
              <th className="w-36 text-end!">{t("businessUi.payroll.gross")}</th>
              <th className="w-36 text-end!">{t("businessUi.payroll.deductions")}</th>
              <th className="w-28 text-end!">{t("businessUi.payroll.net")}</th>
              <th className="hidden min-w-40 lg:table-cell">{t("businessUi.payroll.projectAndAccount")}</th>
              {draft && canWrite && <th className="w-16" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {run.items.map((item) => (
              // A row with a payment cannot be saved, so typing in it would block posting for good.
              <ItemRow
                key={item.id}
                runId={run.id}
                item={item}
                editable={draft && canWrite && !item.transactionId}
                saveColumn={draft && canWrite}
                onUnsaved={onUnsaved}
              />
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t("businessUi.payroll.postingNote")}</p>
      <ConfirmDialog
        open={confirm === "post"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("businessUi.payroll.postTitle", { month: formatMonth(run.period, dateLocale) })}
        description={t("businessUi.payroll.postDescription", {
          count: run.items.filter((i) => i.net > 0).length,
          total: money(run.totals.net, run.currency),
          date: formatDay(run.payDate, "medium", dateLocale),
        })}
        confirmLabel={t("businessUi.payroll.postPayroll")}
        destructive={false}
        onConfirm={() => act("post")}
      />
      <ConfirmDialog
        open={confirm === "unpost"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("businessUi.payroll.unpostTitle")}
        description={t("businessUi.payroll.unpostDescription")}
        confirmLabel={t("businessUi.payroll.unpost")}
        onConfirm={() => act("unpost")}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t("businessUi.payroll.deleteDraftTitle")}
        description={t("businessUi.payroll.deleteDraftDescription")}
        confirmLabel={t("businessUi.payroll.deleteDraft")}
        onConfirm={() => act("delete")}
      />
    </Section>
  );
}

function ItemRow({
  runId,
  item,
  editable,
  saveColumn,
  onUnsaved,
}: {
  runId: string;
  item: PayrollItem;
  editable: boolean;
  /** The table has a column for the Save button, also for rows that cannot be edited. */
  saveColumn: boolean;
  onUnsaved: (id: string, dirty: boolean) => void;
}) {
  const { money } = useApp();
  const { t } = useLocale();
  const refresh = useRefresh();
  const [gross, setGross] = useState(minorToInput(item.gross, item.currency));
  const [deductions, setDeductions] = useState(minorToInput(item.deductions, item.currency));
  const [projectId, setProjectId] = useState<string | null>(item.projectId);
  const [accountId, setAccountId] = useState<string | null>(item.accountId);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setGross(minorToInput(item.gross, item.currency));
    setDeductions(minorToInput(item.deductions, item.currency));
    setProjectId(item.projectId);
    setAccountId(item.accountId);
    // By value: saving one row refreshes them all, and must not discard what is typed in another.
  }, [item.gross, item.deductions, item.currency, item.projectId, item.accountId]);

  const { gross: grossMinor, deductions: deductionsMinor, dirty, invalid, net } = itemEdits(item, { gross, deductions, projectId, accountId });
  const unsaved = editable && dirty;

  useEffect(() => {
    onUnsaved(item.id, unsaved);
    return () => onUnsaved(item.id, false);
  }, [item.id, unsaved, onUnsaved]);

  const save = async () => {
    if (invalid) return toast.error(t("businessUi.payroll.grossMustBePositive"));
    setSaving(true);
    try {
      await clientApi(`/payroll/runs/${runId}/items/${item.id}`, {
        method: "PATCH",
        body: {
          gross: grossMinor,
          deductions: deductionsMinor,
          projectId,
          accountId,
        },
      });
      toast.success(t("businessUi.payroll.itemUpdated", { name: item.employeeName }));
      refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <tr className="align-top [&>td]:px-3 [&>td]:py-2">
      <td className="min-w-0">
        <span className="block truncate font-medium">{item.employeeName}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {[item.employeeTitle, item.currency].filter(Boolean).join(" · ")}
          <span className="lg:hidden">{item.projectName ? ` · ${item.projectName}` : ""}</span>
        </span>
        {editable && (
          <div className="mt-1.5 grid gap-1.5 lg:hidden">
            <ProjectSelect value={projectId} onChange={setProjectId} />
            <AccountSelect value={accountId} onChange={setAccountId} noneLabel={t("businessUi.payroll.noAccount")} />
          </div>
        )}
        {item.transactionId && (
          <Link href={`/transactions?period=all_time&ids=${item.transactionId}`} className="text-xs text-muted-foreground hover:text-foreground">
            <Check className="me-0.5 inline size-3" />{" "}
            {item.transactionStatus === "void" ? t("businessUi.payroll.expenseVoided") : t("businessUi.payroll.expensePosted")}
          </Link>
        )}
      </td>
      <td className="text-end">
        {editable ? (
          <Input
            size="sm"
            inputMode="decimal"
            className="text-end tabular-nums"
            value={gross}
            onChange={(e) => setGross(e.target.value)}
            aria-label={t("businessUi.payroll.gross")}
          />
        ) : (
          <span className="tabular-nums">{money(item.gross, item.currency)}</span>
        )}
      </td>
      <td className="text-end">
        {editable ? (
          <Input
            size="sm"
            inputMode="decimal"
            className="text-end tabular-nums"
            value={deductions}
            onChange={(e) => setDeductions(e.target.value)}
            aria-label={t("businessUi.payroll.deductions")}
          />
        ) : (
          <span className="tabular-nums">{money(item.deductions, item.currency)}</span>
        )}
      </td>
      <td className={cn("text-end font-medium tabular-nums", invalid && "text-red-600 dark:text-red-400")}>{net === null ? "—" : money(net, item.currency)}</td>
      <td className="hidden lg:table-cell">
        {editable ? (
          <div className="grid gap-1.5">
            <ProjectSelect value={projectId} onChange={setProjectId} />
            <AccountSelect value={accountId} onChange={setAccountId} noneLabel={t("businessUi.payroll.noAccount")} />
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Briefcase className="size-3" /> {item.projectName ?? t("businessUi.payroll.noProject")}
            </span>
            <span className="flex items-center gap-1">
              <Wallet className="size-3" /> {item.accountName ?? t("businessUi.payroll.noAccount")}
            </span>
          </span>
        )}
      </td>
      {saveColumn && (
        <td className="text-end">
          {unsaved && (
            <Button size="xs" loading={saving} disabled={invalid} onClick={() => void save()}>
              {t("common.actions.save")}
            </Button>
          )}
        </td>
      )}
    </tr>
  );
}

/**
 * One employee's salary, month by month: which months are paid (with the
 * proof) and which are not, and a way to pay or undo a month.
 */
export function EmployeeSalaryDialog({
  employee,
  onOpenChange,
  onEdit,
}: {
  employee: Employee | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (employee: Employee) => void;
}) {
  const { money, canWrite } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const refresh = useRefresh();
  const detail = useApi<EmployeeDetail>(employee ? `/payroll/employees/${employee.id}` : null);
  const [paying, setPaying] = useState<EmployeeDetail["months"][number] | null>(null);
  const [undoing, setUndoing] = useState<EmployeeDetail["months"][number] | null>(null);
  const months = detail.data?.months ?? [];
  const paidCount = months.filter((m) => m.status === "paid").length;

  const changed = () => {
    void detail.reload();
    refresh("/payroll");
  };

  return (
    <Dialog open={employee !== null} onOpenChange={onOpenChange}>
      <DialogPopup className="w-full max-w-lg">
        <DialogHeader>
          <DialogTitle>{employee?.name}</DialogTitle>
          {employee && (
            <p className="text-sm text-muted-foreground">
              {t("businessUi.payroll.salaryLine", { amount: money(employee.salary, employee.currency), day: ordinal(t, locale, employee.payDay) })}
              {employee.projectName ? ` · ${employee.projectName}` : ""}
            </p>
          )}
        </DialogHeader>
        <DialogPanel className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{t("businessUi.payroll.salaryByMonth")}</p>
            {months.length > 0 && (
              <span className="text-xs text-muted-foreground">{t("businessUi.payroll.paidOfTotal", { paid: paidCount, total: months.length })}</span>
            )}
          </div>
          {detail.loading && !detail.data ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t("businessUi.payroll.loading")}</p>
          ) : months.length === 0 ? (
            <EmptyNote>{t("businessUi.payroll.noMonths")}</EmptyNote>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {months.map((m) => (
                <li key={m.period} className="flex items-center gap-3 px-3 py-2.5">
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg",
                      m.status === "paid" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {m.status === "paid" ? <Check className="size-4" /> : <CalendarDays className="size-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{formatMonth(m.period, dateLocale)}</p>
                    <p className="text-xs text-muted-foreground">
                      {m.status === "paid" ? (
                        <>
                          {t("businessUi.payroll.paidOn", { date: m.paidOn ? formatDay(m.paidOn, "medium", dateLocale) : "" })} ·{" "}
                          <Link href={`/transactions?period=all_time&ids=${m.transactionId}`} className="underline underline-offset-2 hover:text-foreground">
                            {t("businessUi.payroll.viewPaymentProof")}
                          </Link>
                        </>
                      ) : (
                        t("businessUi.payroll.notPaidYet")
                      )}
                    </p>
                  </div>
                  <span className={cn("shrink-0 text-sm tabular-nums", m.status === "paid" && "font-medium")}>{money(m.amount, m.currency)}</span>
                  {canWrite &&
                    (m.status === "paid" ? (
                      <Button
                        size="xs"
                        variant="ghost"
                        onClick={() => setUndoing(m)}
                        aria-label={t("businessUi.payroll.undoMonth", { month: formatMonth(m.period, dateLocale) })}
                      >
                        <Undo2 className="size-3.5" /> {t("businessUi.payroll.undo")}
                      </Button>
                    ) : (
                      <Button size="xs" onClick={() => setPaying(m)}>
                        {t("businessUi.payroll.pay")}
                      </Button>
                    ))}
                </li>
              ))}
            </ul>
          )}
        </DialogPanel>
        <DialogFooter>
          {canWrite && employee && (
            <Button type="button" variant="outline" size="sm" onClick={() => onEdit(employee)}>
              <Pencil className="size-3.5" /> {t("businessUi.payroll.editDetails")}
            </Button>
          )}
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            {t("businessUi.payroll.done")}
          </Button>
        </DialogFooter>
      </DialogPopup>
      {employee && (
        <PaySalaryDialog
          employee={employee}
          month={paying}
          onOpenChange={(open) => !open && setPaying(null)}
          onPaid={() => {
            setPaying(null);
            changed();
          }}
        />
      )}
      <ConfirmDialog
        open={undoing !== null}
        onOpenChange={(open) => !open && setUndoing(null)}
        title={
          undoing ? t("businessUi.payroll.undoSalaryTitle", { month: formatMonth(undoing.period, dateLocale) }) : t("businessUi.payroll.undoSalaryGenericTitle")
        }
        description={t("businessUi.payroll.undoSalaryDescription")}
        confirmLabel={t("businessUi.payroll.undoPayment")}
        onConfirm={async () => {
          if (!employee || !undoing) return;
          try {
            await clientApi(`/payroll/employees/${employee.id}/unpay`, { method: "POST", body: { period: undoing.period } });
            toast.success(t("businessUi.payroll.salaryUndone", { month: formatMonth(undoing.period, dateLocale) }));
            setUndoing(null);
            changed();
          } catch (err) {
            toast.error(errorMessage(err));
          }
        }}
      />
    </Dialog>
  );
}

/** Records one month's salary as paid, with the screenshot or slip as proof. */
function PaySalaryDialog({
  employee,
  month,
  onOpenChange,
  onPaid,
}: {
  employee: Employee;
  month: EmployeeDetail["months"][number] | null;
  onOpenChange: (open: boolean) => void;
  onPaid: () => void;
}) {
  const id = useId();
  const { workspace } = useApp();
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? undefined : locale;
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState("");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [proof, setProof] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const open = month !== null;

  useEffect(() => {
    if (!month) return;
    setAmount(minorToInput(month.amount, month.currency));
    setPaidOn(today(workspace.timezone));
    setAccountId(employee.accountId);
    setNote("");
    setProof([]);
    setError(null);
  }, [month, employee.accountId, workspace.timezone]);

  const close = (next: boolean) => {
    if (!next) discardNewAttachments(proof);
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!month) return;
    setError(null);
    const minor = toMinor(amount, month.currency);
    if (!minor) return setError(t("businessUi.payroll.enterAmountPaid"));
    if (!paidOn) return setError(t("businessUi.payroll.chooseDayPaid"));
    if (!accountId) return setError(t("businessUi.payroll.chooseAccountPaid"));
    if (!proof.length) return setError(t("businessUi.payroll.attachScreenshot"));
    setSaving(true);
    try {
      await clientApi(`/payroll/employees/${employee.id}/pay`, {
        method: "POST",
        body: { period: month.period, paidOn, amount: minor, accountId, note: note.trim() || null, attachmentFileIds: proof.map((f) => f.id) },
      });
      toast.success(t("businessUi.payroll.salaryRecorded", { name: employee.name, month: formatMonth(month.period, dateLocale) }), {
        description: employee.projectName ? t("businessUi.payroll.addedToProjectCost", { project: employee.projectName }) : undefined,
      });
      setProof([]);
      onPaid();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogPopup className="w-full max-w-md">
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader>
            <DialogTitle>{t("businessUi.payroll.paySalaryTitle", { month: month ? formatMonth(month.period, dateLocale) : "" })}</DialogTitle>
            <p className="text-sm text-muted-foreground">{employee.name}</p>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("businessUi.payroll.amountPaid")} htmlFor={`${id}-amount`}>
                <MoneyInput id={`${id}-amount`} value={amount} onChange={setAmount} currency={month?.currency ?? employee.currency} />
              </Field>
              <Field label={t("businessUi.payroll.paidOnLabel")} htmlFor={`${id}-paid-on`}>
                <Input id={`${id}-paid-on`} type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
              </Field>
            </div>
            <Field label={t("businessUi.payroll.paidFrom")} htmlFor={`${id}-account`}>
              <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} enabled={open} />
            </Field>
            <AttachmentField
              value={proof}
              onChange={setProof}
              label={t("businessUi.payroll.paymentScreenshot")}
              hint={t("businessUi.payroll.paymentScreenshotHint")}
            />
            <Field label={t("businessUi.payroll.noteLabel")} htmlFor={`${id}-note`}>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("businessUi.payroll.notePlaceholder")} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {t("businessUi.payroll.markAsPaid")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
