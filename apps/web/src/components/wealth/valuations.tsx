"use client";

import { formatDay, minorToInput, today } from "@financeos/core";
import { Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { EmptyNote } from "@/components/app/blocks";
import { SERIES, TrendChart } from "@/components/charts/charts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Valuation } from "@/lib/api/types/wealth";
import { formatMoney } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";
import { serverCopy } from "@/lib/server-copy";
import { toast } from "@/lib/toast";
import { Field, FormError, MoneyInput, toMinor, useRefresh } from "./shared";

/**
 * Records what a holding is worth on a day. The newest-dated valuation
 * becomes its current value; an older one only fills in the history.
 */
export function ValuationDialog({
  open,
  onOpenChange,
  endpoint,
  name,
  currency,
  currentValue,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `/assets/:id` or `/investments/:id`. */
  endpoint: string;
  name: string;
  currency: string;
  currentValue: number | null;
}) {
  const { t } = useLocale();
  const id = useId();
  const { workspace } = useApp();
  const refresh = useRefresh();
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today(workspace.timezone));
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValue(currentValue === null ? "" : minorToInput(currentValue, currency));
    setDate(today(workspace.timezone));
    setNote("");
    setError(null);
  }, [open, currentValue, currency, workspace.timezone]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const minor = toMinor(value, currency);
    if (minor === null) return setError(t("holdingsUi.valuations.valueFormatError"));
    setSaving(true);
    setError(null);
    try {
      await clientApi(`${endpoint}/valuations`, {
        method: "POST",
        body: { value: minor, date, note: note.trim() || null },
      });
      toast.success(t("holdingsUi.valuations.recorded"));
      refresh();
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
            <DialogTitle>{t("holdingsUi.valuations.updateValueTitle", { name })}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("holdingsUi.valuations.valueDescription")}</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("holdingsUi.valuations.value")} htmlFor={`${id}-value`}>
                <MoneyInput id={`${id}-value`} value={value} onChange={setValue} currency={currency} required />
              </Field>
              <Field label={t("holdingsUi.valuations.asOf")} htmlFor={`${id}-date`}>
                <Input id={`${id}-date`} type="date" value={date} max={today(workspace.timezone)} onChange={(e) => setDate(e.target.value)} required />
              </Field>
            </div>
            <Field label={t("holdingsUi.valuations.note")} htmlFor={`${id}-note`}>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("holdingsUi.valuations.notePlaceholder")} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("holdingsUi.investments.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {t("holdingsUi.valuations.saveValue")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

/** Value over time from valuations (oldest first on the chart) with the list below. */
export function ValuationHistory({
  endpoint,
  valuations,
  currency,
  canEdit,
}: {
  endpoint: string;
  valuations: Valuation[];
  currency: string;
  canEdit: boolean;
}) {
  const { t, locale } = useLocale();
  const { money } = useApp();
  const refresh = useRefresh();
  const [removing, setRemoving] = useState<string | null>(null);
  if (!valuations.length) return <EmptyNote>{t("holdingsUi.valuations.noValuations")}</EmptyNote>;
  const points = [...valuations].sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));
  const remove = async (valuationId: string) => {
    setRemoving(valuationId);
    try {
      await clientApi(`${endpoint}/valuations/${valuationId}`, {
        method: "DELETE",
      });
      toast.success(t("holdingsUi.valuations.removed"));
      refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRemoving(null);
    }
  };
  return (
    <div className="space-y-3">
      {points.length > 1 && (
        <TrendChart
          data={points.map((v) => ({ label: v.date, value: v.value }))}
          series={[{ key: "value", label: t("holdingsUi.valuations.chartValue"), color: SERIES.primary }]}
          format={(v) => money(v, currency)}
          axisFormat={(v) => formatMoney(v, currency, { locale, compact: true })}
          tickFormat={(label) => formatDay(label, "short", locale === "en" ? undefined : locale)}
          labelFormat={(label) => formatDay(label, undefined, locale === "en" ? undefined : locale)}
          height={180}
          table={false}
        />
      )}
      <ul className="divide-y divide-border">
        {valuations.map((v) => (
          <li key={v.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block text-sm tabular-nums">{money(v.value, currency)}</span>
              <span className="block truncate text-xs text-muted-foreground">
                {formatDay(v.date, undefined, locale === "en" ? undefined : locale)}
                {v.note ? ` · ${serverCopy(v.note, locale)}` : ""}
              </span>
            </span>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("holdingsUi.valuations.removeValuation")}
                loading={removing === v.id}
                onClick={() => void remove(v.id)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
