"use client";

import { ACCOUNT_KINDS, type AccountKind, minorToInput, parseMoneyInput, SELECTABLE_CURRENCIES, today } from "@financeos/core";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/side-dialog";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { clientApi, errorMessage } from "@/lib/api/client";
import type { Account } from "@/lib/api/types";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { invalidateApiCache } from "@/lib/use-api";
import { openingToInput, parseOpening } from "./opening-balance";

/** Presets for the providers people in Bangladesh actually use. */
export const PROVIDERS: Array<{ value: string; label: string; kind: AccountKind; currency?: string }> = [
  { value: "bkash", label: "bKash", kind: "mobile_wallet" },
  { value: "nagad", label: "Nagad", kind: "mobile_wallet" },
  { value: "rocket", label: "Rocket", kind: "mobile_wallet" },
  { value: "upay", label: "Upay", kind: "mobile_wallet" },
  { value: "bank", label: "Bank account", kind: "bank" },
  { value: "card", label: "Credit card", kind: "card" },
  { value: "cash", label: "Cash", kind: "cash" },
  { value: "wise", label: "Wise", kind: "digital_wallet", currency: "USD" },
  { value: "payoneer", label: "Payoneer", kind: "digital_wallet", currency: "USD" },
  { value: "paypal", label: "PayPal", kind: "digital_wallet", currency: "USD" },
  { value: "stripe", label: "Stripe", kind: "payment_processor", currency: "USD" },
  { value: "binance", label: "Binance", kind: "crypto_wallet", currency: "USDT" },
  { value: "crypto", label: "Crypto wallet", kind: "crypto_wallet", currency: "BTC" },
  { value: "other", label: "Other", kind: "other" },
];

export function AccountFormDialog({ open, onOpenChange, account }: { open: boolean; onOpenChange: (open: boolean) => void; account?: Account | null }) {
  const id = useId();
  const router = useRouter();
  const { workspace } = useApp();
  const { t } = useLocale();
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("bkash");
  const [kind, setKind] = useState<AccountKind>("mobile_wallet");
  const [currency, setCurrency] = useState(workspace.baseCurrency);
  const [opening, setOpening] = useState("0");
  const [openingDate, setOpeningDate] = useState(today(workspace.timezone));
  const [institution, setInstitution] = useState("");
  const [mask, setMask] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [includeInNetWorth, setIncludeInNetWorth] = useState(true);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setName(account?.name ?? "");
    setProvider(account?.provider ?? "bkash");
    setKind(account?.kind ?? "mobile_wallet");
    setCurrency(account?.currency ?? workspace.baseCurrency);
    setOpening(account ? openingToInput(account.openingBalance, account.currency, account.kind) : "0");
    setOpeningDate(account?.openingDate ?? today(workspace.timezone));
    setInstitution(account?.institution ?? "");
    setMask(account?.mask ?? "");
    setCreditLimit(account?.creditLimit ? minorToInput(account.creditLimit, account.currency) : "");
    setIncludeInNetWorth(account?.includeInNetWorth ?? true);
    setNotes(account?.notes ?? "");
  }, [open, account, workspace.baseCurrency, workspace.timezone]);

  // Generic presets are words, not brands, so they follow the interface language.
  const providerName = (p: (typeof PROVIDERS)[number]) =>
    ["bank", "card", "cash", "crypto", "other"].includes(p.value) ? t(`money.accounts.providers.${p.value}` as never) : p.label;

  const chooseProvider = (value: string) => {
    setProvider(value);
    const preset = PROVIDERS.find((p) => p.value === value);
    if (!preset) return;
    setKind(preset.kind);
    if (preset.currency && !account) setCurrency(preset.currency);
    if (!name || PROVIDERS.some((p) => providerName(p) === name)) setName(providerName(preset));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const openingMinor = parseOpening(opening || "0", currency, kind);
    if (openingMinor === null) return setError(t("money.accounts.form.invalidOpening"));
    const limit = creditLimit.trim() ? parseMoneyInput(creditLimit, currency) : null;
    if (kind === "card" && creditLimit.trim() && limit === null) return setError(t("money.accounts.form.invalidLimit"));
    const isLiability = kind === "card";
    const body = {
      name: name.trim(),
      kind,
      provider,
      institution: institution.trim() || null,
      mask: mask.trim() || null,
      currency,
      openingBalance: openingMinor,
      openingDate,
      creditLimit: limit,
      isLiability,
      includeInNetWorth,
      notes: notes.trim() || null,
    };
    setSaving(true);
    try {
      if (account) await clientApi(`/accounts/${account.id}`, { method: "PATCH", body });
      else await clientApi("/accounts", { method: "POST", body });
      toast.success(account ? t("money.accounts.form.saved") : t("money.accounts.form.added"));
      invalidateApiCache("/accounts");
      onOpenChange(false);
      router.refresh();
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
            <DialogTitle>{account ? t("money.accounts.form.editTitle", { name: account.name }) : t("money.accounts.form.addTitle")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {PROVIDERS.map((p) => (
                <Button key={p.value} type="button" size="xs" variant={provider === p.value ? "default" : "outline"} onClick={() => chooseProvider(p.value)}>
                  {providerName(p)}
                </Button>
              ))}
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${id}-name`}>{t("money.accounts.form.name")}</Label>
              <Input id={`${id}-name`} required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("money.accounts.form.namePlaceholder")} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-kind`}>{t("money.accounts.form.type")}</Label>
                <Select value={kind} onValueChange={(v) => typeof v === "string" && setKind(v as AccountKind)}>
                  <SelectTrigger id={`${id}-kind`}>
                    <SelectValue>{t(`money.accounts.kind.${kind}` as never)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {t(`money.accounts.kind.${k}` as never)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-currency`}>{t("money.accounts.form.currency")}</Label>
                <Select value={currency} onValueChange={(v) => typeof v === "string" && setCurrency(v)}>
                  <SelectTrigger id={`${id}-currency`}>
                    <SelectValue>{currency}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {[...new Set([currency, ...SELECTABLE_CURRENCIES])].map((code) => (
                      <SelectItem key={code} value={code}>
                        {code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-opening`}>{kind === "card" ? t("money.accounts.form.amountOwedOn") : t("money.accounts.form.balanceOn")}</Label>
                <Input id={`${id}-opening`} dir="ltr" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-date`}>{t("money.accounts.form.date")}</Label>
                <Input id={`${id}-date`} type="date" value={openingDate} onChange={(e) => setOpeningDate(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor={`${id}-institution`}>{t("money.accounts.form.institution")}</Label>
                <Input
                  id={`${id}-institution`}
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder={t("appUi.accountForm.institutionPlaceholder")}
                  dir="auto"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-mask`}>{t("money.accounts.form.lastDigits")}</Label>
                <Input id={`${id}-mask`} maxLength={8} value={mask} onChange={(e) => setMask(e.target.value)} placeholder="4321" />
              </div>
            </div>
            {kind === "card" && (
              <div className="space-y-1">
                <Label htmlFor={`${id}-limit`}>{t("money.accounts.form.creditLimit")}</Label>
                <Input id={`${id}-limit`} inputMode="decimal" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} />
              </div>
            )}
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm">
              <span>
                {t("money.accounts.form.countInNetWorth")}
                <span className="block text-xs text-muted-foreground">{t("money.accounts.form.excludeHelp")}</span>
              </span>
              <Switch checked={includeInNetWorth} onCheckedChange={setIncludeInNetWorth} />
            </label>
            <div className="space-y-1">
              <Label htmlFor={`${id}-notes`}>{t("money.accounts.form.notes")}</Label>
              <Textarea id={`${id}-notes`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            {error && (
              <p role="alert" className="rounded-lg bg-destructive/8 px-3 py-2 text-sm text-destructive-foreground">
                {error}
              </p>
            )}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("money.accounts.form.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              {account ? t("money.accounts.form.save") : t("money.accounts.form.add")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
