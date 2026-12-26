"use client";

import { formatDay, minorToInput, today } from "@financeos/core";
import { Car, CircleAlert, Gem, HandCoins, Pencil, Plus, Tag, Trash2, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, Suspense, useCallback, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { type Attachment, AttachmentField, discardNewAttachments } from "@/components/app/attachment-field";
import { EmptyState, Facts, Section, StatCard, StatusBadge } from "@/components/app/blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";

import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Asset, AssetDetail, AssetKind, AssetList, SellResult } from "@/lib/api/types/wealth";
import { cn } from "@/lib/cn";
import { percentText } from "@/lib/format";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { type SaleMode, saleDefaults } from "./sale-form";
import {
  AccountSelect,
  ConfirmDialog,
  CurrencySelect,
  Field,
  FormError,
  KindSelect,
  LinkedTransactions,
  MoneyInput,
  NewParamOpener,
  ParamTabs,
  ProjectSelect,
  SwitchRow,
  toMinor,
  useRefresh,
  useWealthKindLabels,
} from "./shared";
import { ValuationDialog, ValuationHistory } from "./valuations";

// ------------------------------------------------------------------- list

export function AssetsView({ list, status }: { list: AssetList; status: string }) {
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : locale;
  const assetKinds = useWealthKindLabels().assets;
  const { money, canWrite, isBusiness } = useApp();
  const [creating, setCreating] = useState(false);
  const [valuing, setValuing] = useState<Asset | null>(null);
  const [selling, setSelling] = useState<Asset | null>(null);
  const openCreate = useCallback(() => setCreating(true), []);
  const { totals } = list;

  const dialogs = (
    <>
      <Suspense>
        <NewParamOpener onNew={openCreate} />
      </Suspense>
      <AssetFormDialog open={creating} onOpenChange={setCreating} />
      {valuing && (
        <ValuationDialog
          open={Boolean(valuing)}
          onOpenChange={(open) => !open && setValuing(null)}
          endpoint={`/assets/${valuing.id}`}
          name={valuing.name}
          currency={valuing.currency}
          currentValue={valuing.currentValue}
        />
      )}
      {selling && <SellDialog open={Boolean(selling)} onOpenChange={(open) => !open && setSelling(null)} asset={selling} />}
    </>
  );

  const tabs = (
    <ParamTabs
      param="status"
      label={t("wealth.assets.status")}
      value={status}
      options={[
        { value: "owned", label: t("wealth.assets.owned") },
        { value: "sold", label: t("wealth.assets.sold") },
        { value: "disposed", label: t("wealth.assets.disposed") },
        { value: "all", label: t("wealth.assets.all") },
      ]}
    />
  );

  if (list.items.length === 0 && status === "owned") {
    return (
      <>
        {tabs}
        <EmptyState
          icon={Car}
          title={t("wealth.assets.emptyTitle")}
          description={t("wealth.assets.emptyDescription")}
          action={
            canWrite ? (
              <Button size="sm" onClick={openCreate}>
                <Plus className="size-3.5" /> {t("wealth.assets.add")}
              </Button>
            ) : undefined
          }
        />
        {dialogs}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Gem}
          label={t("wealth.assets.currentValue")}
          value={money(totals.currentValue)}
          hint={t("wealth.assets.ownedCount", { count: totals.count })}
          tone="good"
          href="/wealth/net-worth"
        />
        <StatCard icon={Tag} label={t("wealth.assets.paid")} value={money(totals.purchasePrice)} hint={t("wealth.assets.knownPrice")} />
        <StatCard
          icon={TrendingUp}
          label={t("wealth.assets.gainPurchase")}
          value={money(totals.gain, undefined, { signed: true })}
          hint={t("wealth.assets.unrealised")}
          tone={totals.gain < 0 ? "warn" : "default"}
        />
        <StatCard
          icon={HandCoins}
          label={t("wealth.assets.realisedSales")}
          value={money(totals.realizedGain, undefined, { signed: true })}
          hint={status === "owned" ? t("wealth.assets.seeSold") : t("wealth.assets.soldList")}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabs}
        {totals.byKind.map((k) => (
          <span key={k.kind} className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
            {assetKinds[k.kind]} · {k.count} · <span className="tabular-nums">{money(k.currentValue, undefined, { compact: true })}</span>
          </span>
        ))}
      </div>

      {list.unconvertible.length > 0 && (
        <Link
          href="/settings/currency"
          className="flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 hover:bg-amber-500/15 dark:text-amber-300"
        >
          <CircleAlert className="size-3.5 shrink-0" />
          {t(list.unconvertible.length === 1 ? "wealth.assets.missingRatesOne" : "wealth.assets.missingRatesMany", {
            names: list.unconvertible.map((u) => `${u.name} (${u.currency})`).join(locale === "ar-PS" ? "، " : ", "),
          })}
        </Link>
      )}

      {list.items.length === 0 ? (
        <EmptyState
          icon={Car}
          title={status === "sold" ? t("wealth.assets.noSold") : status === "disposed" ? t("wealth.assets.noDisposed") : t("wealth.assets.noAssets")}
          description={t("wealth.assets.historicalDescription")}
          action={
            <Button size="sm" variant="outline" render={<Link href="/wealth/assets" />}>
              {t("wealth.assets.viewOwned")}
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-start [&>th]:font-medium">
                <th>{t("wealth.assets.asset")}</th>
                <th className="hidden md:table-cell">{t("wealth.assets.bought")}</th>
                {isBusiness && <th className="hidden lg:table-cell">{t("wealth.assets.project")}</th>}
                <th className="text-end!">{t("wealth.assets.value")}</th>
                <th className="hidden text-end! sm:table-cell">{t("wealth.assets.gain")}</th>
                {canWrite && <th className="hidden w-40 md:table-cell" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.items.map((asset) => (
                <tr key={asset.id} className="[&>td]:px-3 [&>td]:py-2.5">
                  <td className="min-w-0">
                    <Link href={`/wealth/assets/${asset.id}`} className="block hover:underline underline-offset-4">
                      <span className="flex items-center gap-2">
                        <span dir="auto" className="truncate font-medium">
                          {asset.name}
                        </span>
                        {asset.status !== "owned" && (
                          <StatusBadge
                            status={asset.status === "sold" ? "paid" : "cancelled"}
                            label={asset.status === "sold" ? t("wealth.assets.sold") : t("wealth.assets.disposed")}
                          />
                        )}
                      </span>
                    </Link>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[assetKinds[asset.kind], asset.owner, asset.currency].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="hidden text-xs text-muted-foreground md:table-cell">
                    {asset.purchasePrice !== null ? money(asset.purchasePrice, asset.currency) : "—"}
                    {asset.purchaseDate && <span className="block">{formatDay(asset.purchaseDate, undefined, dateLocale)}</span>}
                  </td>
                  {isBusiness && <td className="hidden text-xs text-muted-foreground lg:table-cell">{asset.projectName ?? "—"}</td>}
                  <td className="text-end">
                    <span className="block tabular-nums">{money(asset.status === "owned" ? asset.currentValue : (asset.soldAmount ?? 0), asset.currency)}</span>
                    <span className="block text-xs text-muted-foreground">
                      {asset.status === "owned"
                        ? asset.valuedAt
                          ? t("wealth.assets.valuedOn", { date: formatDay(asset.valuedAt, "short", dateLocale) })
                          : t("wealth.assets.notValued")
                        : t(asset.status === "sold" ? "wealth.assets.soldOn" : "wealth.assets.disposedOn", {
                            date: asset.soldOn ? formatDay(asset.soldOn, "short", dateLocale) : "",
                          })}
                    </span>
                  </td>
                  <td className="hidden text-end sm:table-cell">
                    {asset.gain === null ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <>
                        <span className={cn("block tabular-nums", asset.gain > 0 ? "text-money-in" : asset.gain < 0 && "text-red-600 dark:text-red-400")}>
                          {money(asset.gain, asset.currency, { signed: true })}
                        </span>
                        <span className="block text-xs text-muted-foreground">{percentText(asset.gainPercent)}</span>
                      </>
                    )}
                  </td>
                  {canWrite && (
                    <td className="hidden text-end md:table-cell">
                      {asset.status === "owned" && (
                        <span className="inline-flex gap-1">
                          <Button size="xs" variant="outline" onClick={() => setValuing(asset)}>
                            {t("wealth.assets.value")}
                          </Button>
                          <Button size="xs" variant="ghost" onClick={() => setSelling(asset)}>
                            {t("wealth.assets.sell")}
                          </Button>
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialogs}
    </div>
  );
}

export function AddAssetButton() {
  const { t } = useLocale();
  const { canWrite } = useApp();
  const [open, setOpen] = useState(false);
  if (!canWrite) return null;
  return (
    <>
      <Button size="xs" onClick={() => setOpen(true)}>
        <Plus className="size-3.5" /> {t("wealth.assets.add")}
      </Button>
      <AssetFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

// ------------------------------------------------------------------- forms

export function AssetFormDialog({ open, onOpenChange, asset }: { open: boolean; onOpenChange: (open: boolean) => void; asset?: Asset | null }) {
  const { t } = useLocale();
  const assetKinds = useWealthKindLabels().assets;
  const id = useId();
  const router = useRouter();
  const refresh = useRefresh();
  const { workspace, isBusiness } = useApp();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<AssetKind>("electronics");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [purchasePrice, setPurchasePrice] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [currentValue, setCurrentValue] = useState("");
  const [owner, setOwner] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [recordPayment, setRecordPayment] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [invoice, setInvoice] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setName(asset?.name ?? "");
    setKind(asset?.kind ?? "electronics");
    setCurrency(asset?.currency ?? workspace.baseCurrency);
    setPurchasePrice(asset && asset.purchasePrice !== null ? minorToInput(asset.purchasePrice, asset.currency) : "");
    setPurchaseDate(asset?.purchaseDate ?? "");
    setCurrentValue(asset ? minorToInput(asset.currentValue, asset.currency) : "");
    setOwner(asset?.owner ?? "");
    setProjectId(asset?.projectId ?? null);
    setNotes(asset?.notes ?? "");
    setRecordPayment(false);
    setAccountId(null);
    setInvoice([]);
  }, [open, asset, workspace.baseCurrency]);

  const close = (next: boolean) => {
    if (!next) discardNewAttachments(invoice);
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const price = purchasePrice ? toMinor(purchasePrice, currency) : null;
    if (purchasePrice && price === null) return setError(t("wealth.assets.priceError"));
    const value = currentValue ? toMinor(currentValue, currency) : price;
    if (value === null) return setError(t("wealth.assets.valueError"));
    if (recordPayment && !accountId) return setError(t("wealth.assets.paidAccountError"));
    if (recordPayment && !invoice.length) return setError(t("wealth.assets.invoiceError"));
    if (recordPayment && !price) return setError(t("wealth.assets.paymentPriceError"));
    const common = {
      name: name.trim(),
      kind,
      currency,
      purchasePrice: price,
      purchaseDate: purchaseDate || null,
      owner: owner.trim() || null,
      projectId,
      notes: notes.trim() || null,
    };
    setSaving(true);
    try {
      if (asset) {
        await clientApi(`/assets/${asset.id}`, {
          method: "PATCH",
          body: common,
        });
        toast.success(t("wealth.assets.updated"));
        refresh();
      } else {
        const created = await clientApi<AssetDetail>("/assets", {
          method: "POST",
          body: {
            ...common,
            currentValue: value,
            paidFromAccountId: recordPayment ? accountId : null,
            attachmentFileIds: recordPayment && invoice.length ? invoice.map((file) => file.id) : undefined,
          },
        });
        toast.success(recordPayment ? t("wealth.assets.addedWithPurchase") : t("wealth.assets.added"));
        refresh();
        router.push(`/wealth/assets/${created.id}`);
        // Linked to the purchase unless the payment was switched off.
        if (!recordPayment) discardNewAttachments(invoice);
        setInvoice([]);
      }
      onOpenChange(false);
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
            <DialogTitle>{asset ? t("wealth.assets.editName", { name: asset.name }) : t("wealth.assets.add")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <Field label={t("wealth.assets.name")} htmlFor={`${id}-name`}>
              <Input
                id={`${id}-name`}
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("wealth.assets.namePlaceholder")}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("wealth.assets.type")} htmlFor={`${id}-kind`}>
                <KindSelect id={`${id}-kind`} value={kind} onChange={setKind} labels={assetKinds} />
              </Field>
              <Field label={t("wealth.assets.currency")} htmlFor={`${id}-currency`}>
                <CurrencySelect id={`${id}-currency`} value={currency} onChange={setCurrency} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("wealth.assets.purchasePrice")} htmlFor={`${id}-price`}>
                <MoneyInput
                  id={`${id}-price`}
                  value={purchasePrice}
                  onChange={setPurchasePrice}
                  currency={currency}
                  placeholder={t("wealth.assets.optional")}
                />
              </Field>
              <Field label={t("wealth.assets.boughtOn")} htmlFor={`${id}-bought`}>
                <Input id={`${id}-bought`} type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
              </Field>
            </div>
            {!asset && (
              <Field label={t("wealth.assets.worthNow")} htmlFor={`${id}-value`} hint={t("wealth.assets.valueHint")}>
                <MoneyInput id={`${id}-value`} value={currentValue} onChange={setCurrentValue} currency={currency} />
              </Field>
            )}
            <div className={cn("grid gap-3", isBusiness && "grid-cols-2")}>
              <Field label={t("wealth.assets.owner")} htmlFor={`${id}-owner`}>
                <Input id={`${id}-owner`} value={owner} onChange={(e) => setOwner(e.target.value)} placeholder={t("wealth.assets.ownerPlaceholder")} />
              </Field>
              {isBusiness && (
                <Field label={t("wealth.assets.project")} htmlFor={`${id}-project`}>
                  <ProjectSelect id={`${id}-project`} value={projectId} onChange={setProjectId} enabled={open} />
                </Field>
              )}
            </div>
            {!asset && (
              <div className="space-y-2 rounded-lg border border-border px-3 py-2">
                <SwitchRow
                  id={`${id}-record`}
                  title={t("wealth.assets.recordPayment")}
                  hint={t("wealth.assets.paymentHint")}
                  checked={recordPayment}
                  onCheckedChange={setRecordPayment}
                />
                {recordPayment && (
                  <>
                    <Field label={t("wealth.assets.paidFrom")} htmlFor={`${id}-account`}>
                      <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} enabled={open} />
                    </Field>
                    <AttachmentField value={invoice} onChange={setInvoice} label={t("wealth.assets.purchaseInvoice")} hint={t("wealth.assets.invoiceHint")} />
                  </>
                )}
              </div>
            )}
            <Field label={t("wealth.assets.notes")} htmlFor={`${id}-notes`}>
              <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
              {t("wealth.assets.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {asset ? t("wealth.assets.save") : t("wealth.assets.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

export function SellDialog({ open, onOpenChange, asset }: { open: boolean; onOpenChange: (open: boolean) => void; asset: Asset }) {
  const { t } = useLocale();
  const id = useId();
  const refresh = useRefresh();
  const { workspace, money } = useApp();
  const [mode, setMode] = useState<SaleMode>("sold");
  const [date, setDate] = useState(today(workspace.timezone));
  const [amount, setAmount] = useState("");
  const [intoAccount, setIntoAccount] = useState(true);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const switchTo = useCallback(
    (next: SaleMode) => {
      const defaults = saleDefaults(next, asset);
      setMode(next);
      setAmount(defaults.amount);
      setIntoAccount(defaults.intoAccount);
    },
    [asset],
  );

  useEffect(() => {
    if (!open) return;
    switchTo("sold");
    setDate(today(workspace.timezone));
    setAccountId(null);
    setNote("");
    setError(null);
  }, [open, switchTo, workspace.timezone]);

  const minor = amount ? toMinor(amount, asset.currency) : 0;
  const gain = asset.purchasePrice !== null && minor !== null ? minor - asset.purchasePrice : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (minor === null) return setError(t("wealth.assets.amountError"));
    if (mode === "sold" && !minor) return setError(t("wealth.assets.salePriceError"));
    const withProceeds = intoAccount && minor > 0;
    if (withProceeds && !accountId) return setError(t("wealth.assets.proceedsAccountError"));
    setSaving(true);
    setError(null);
    try {
      const result = await clientApi<SellResult>(`/assets/${asset.id}/sell`, {
        method: "POST",
        body: {
          status: mode,
          date,
          amount: minor,
          proceedsAccountId: withProceeds ? accountId : null,
          note: note.trim() || null,
        },
      });
      toast.success(mode === "sold" ? t("wealth.assets.saleRecorded") : t("wealth.assets.markedDisposed"), {
        description:
          result.realizedGain !== null
            ? t("wealth.assets.gainAmount", {
                label: result.realizedGain >= 0 ? t("wealth.assets.gain") : t("wealth.assets.loss"),
                amount: money(Math.abs(result.realizedGain), asset.currency),
              })
            : undefined,
      });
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
            <DialogTitle>{t("wealth.assets.sellName", { name: asset.name })}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <div className="flex gap-1.5">
              {(["sold", "disposed"] as const).map((m) => (
                <Button key={m} type="button" size="xs" variant={mode === m ? "default" : "outline"} onClick={() => m !== mode && switchTo(m)}>
                  {m === "sold" ? t("wealth.assets.soldIt") : t("wealth.assets.disposedOfIt")}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={mode === "sold" ? t("wealth.assets.soldFor") : t("wealth.assets.received")} htmlFor={`${id}-amount`}>
                <MoneyInput id={`${id}-amount`} value={amount} onChange={setAmount} currency={asset.currency} />
              </Field>
              <Field label={t("wealth.assets.on")} htmlFor={`${id}-date`}>
                <Input id={`${id}-date`} type="date" value={date} max={today(workspace.timezone)} onChange={(e) => setDate(e.target.value)} required />
              </Field>
            </div>
            {gain !== null && (
              <p
                className={cn(
                  "rounded-lg px-3 py-2 text-sm",
                  gain >= 0 ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/10 text-amber-700 dark:text-amber-300",
                )}
              >
                {t("wealth.assets.gainAgainst", {
                  label: gain >= 0 ? t("wealth.assets.gain") : t("wealth.assets.loss"),
                  amount: money(Math.abs(gain), asset.currency),
                  price: money(asset.purchasePrice, asset.currency),
                })}
              </p>
            )}
            <div className="space-y-2 rounded-lg border border-border px-3 py-2">
              <SwitchRow
                id={`${id}-proceeds`}
                title={t("wealth.assets.moneyIntoAccount")}
                hint={t("wealth.assets.proceedsHint")}
                checked={intoAccount}
                onCheckedChange={setIntoAccount}
              />
              {intoAccount && (
                <Field label={t("wealth.assets.account")} htmlFor={`${id}-account`}>
                  <AccountSelect id={`${id}-account`} value={accountId} onChange={setAccountId} enabled={open} />
                </Field>
              )}
            </div>
            <Field label={t("wealth.assets.note")} htmlFor={`${id}-note`}>
              <Input id={`${id}-note`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("wealth.assets.notePlaceholder")} />
            </Field>
            <FormError error={error} />
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("wealth.assets.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {mode === "sold" ? t("wealth.assets.recordSale") : t("wealth.assets.markDisposed")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

// ------------------------------------------------------------------ detail

export function AssetDetailView({ asset }: { asset: AssetDetail }) {
  const { t, locale } = useLocale();
  const dateLocale = locale === "en" ? "en-GB" : locale;
  const assetKinds = useWealthKindLabels().assets;
  const { money, canWrite } = useApp();
  const router = useRouter();
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [valuing, setValuing] = useState(false);
  const [selling, setSelling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reopening, setReopening] = useState(false);
  const owned = asset.status === "owned";
  const linked = asset.transactions.length;

  const remove = async () => {
    try {
      await clientApi(`/assets/${asset.id}`, {
        method: "DELETE",
        query: { voidLinked: linked > 0 },
      });
      toast.success(t("wealth.assets.deleted"));
      refresh();
      router.push("/wealth/assets");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const reopen = async () => {
    try {
      await clientApi(`/assets/${asset.id}`, {
        method: "PATCH",
        body: { status: "owned" },
      });
      toast.success(t("wealth.assets.ownedAgain"), {
        description: t("wealth.assets.voidProceeds"),
      });
      refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4">
          <div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              {assetKinds[asset.kind]} · {asset.currency}
              {!owned && (
                <StatusBadge
                  status={asset.status === "sold" ? "paid" : "cancelled"}
                  label={asset.status === "sold" ? t("wealth.assets.sold") : t("wealth.assets.disposed")}
                />
              )}
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{money(owned ? asset.currentValue : (asset.soldAmount ?? 0), asset.currency)}</p>
            {asset.baseCurrentValue !== null && asset.baseCurrentValue !== asset.currentValue && owned && (
              <p className="text-sm text-muted-foreground">≈ {money(asset.baseCurrentValue)}</p>
            )}
            {asset.baseCurrentValue === null && (
              <Link href="/settings/currency" className="text-xs text-amber-600 hover:underline dark:text-amber-400">
                {t("wealth.assets.missingRateFor", { currency: asset.currency })}
              </Link>
            )}
            {asset.gain !== null && (
              <p className={cn("mt-1 text-sm tabular-nums", asset.gain >= 0 ? "text-money-in" : "text-red-600 dark:text-red-400")}>
                {money(asset.gain, asset.currency, { signed: true })} ({percentText(asset.gainPercent)}){" "}
                {owned ? t("wealth.assets.vsPurchasePrice") : t("wealth.assets.realised")}
              </p>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {owned
                ? asset.valuedAt
                  ? t("wealth.assets.lastValued", { date: formatDay(asset.valuedAt, undefined, dateLocale) }) +
                    (asset.valuationAgeDays && asset.valuationAgeDays > 180 ? t("wealth.assets.valuationDue") : "")
                  : t("wealth.assets.notValuedYet")
                : t(asset.status === "sold" ? "wealth.assets.soldOn" : "wealth.assets.disposedOn", {
                    date: asset.soldOn ? formatDay(asset.soldOn, undefined, dateLocale) : "",
                  })}
            </p>
          </div>
          {canWrite && (
            <div className="flex flex-wrap gap-2">
              {owned ? (
                <>
                  <Button size="sm" onClick={() => setValuing(true)}>
                    <TrendingUp className="size-3.5" /> {t("wealth.assets.updateValue")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setSelling(true)}>
                    <HandCoins className="size-3.5" /> {t("wealth.assets.sell")}
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setReopening(true)}>
                  {t("wealth.assets.markOwned")}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> {t("wealth.assets.edit")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                <Trash2 className="size-3.5" /> {t("wealth.assets.delete")}
              </Button>
            </div>
          )}
        </div>
        <Section title={t("wealth.assets.valueOverTime")} hint={t("wealth.assets.everyValuation")}>
          <ValuationHistory endpoint={`/assets/${asset.id}`} valuations={asset.valuations} currency={asset.currency} canEdit={canWrite} />
        </Section>
      </div>

      <Section title={t("wealth.assets.details")}>
        <Facts
          items={[
            {
              label: t("wealth.assets.purchasePrice"),
              value: asset.purchasePrice !== null ? money(asset.purchasePrice, asset.currency) : "—",
            },
            {
              label: t("wealth.assets.boughtOn"),
              value: asset.purchaseDate ? formatDay(asset.purchaseDate, undefined, dateLocale) : "—",
            },
            { label: t("wealth.assets.owner"), value: asset.owner ?? "—" },
            asset.projectName ? { label: t("wealth.assets.project"), value: asset.projectName } : false,
            !owned && {
              label: t("wealth.assets.soldFor"),
              value: money(asset.soldAmount ?? 0, asset.currency),
            },
            asset.notes ? { label: t("wealth.assets.notes"), value: asset.notes } : false,
          ]}
        />
      </Section>

      <Section title={t("wealth.assets.moneyMoved")} hint={t("wealth.assets.linkedProceeds")}>
        <LinkedTransactions items={asset.transactions} empty={t("wealth.assets.noTransactions")} />
      </Section>

      <AssetFormDialog open={editing} onOpenChange={setEditing} asset={asset} />
      <ValuationDialog
        open={valuing}
        onOpenChange={setValuing}
        endpoint={`/assets/${asset.id}`}
        name={asset.name}
        currency={asset.currency}
        currentValue={asset.currentValue}
      />
      <SellDialog open={selling} onOpenChange={setSelling} asset={asset} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("wealth.assets.deleteName", { name: asset.name })}
        description={
          linked
            ? t(linked === 1 ? "wealth.assets.deleteLinkedOne" : "wealth.assets.deleteLinkedMany", { count: linked })
            : t("wealth.assets.deleteNoTransactions")
        }
        confirmLabel={linked ? t("wealth.assets.deleteAndVoid") : t("wealth.assets.delete")}
        onConfirm={remove}
      />
      <ConfirmDialog
        open={reopening}
        onOpenChange={setReopening}
        title={t("wealth.assets.reopenTitle")}
        description={t("wealth.assets.reopenDescription")}
        confirmLabel={t("wealth.assets.markOwned")}
        destructive={false}
        onConfirm={reopen}
      />
    </div>
  );
}
