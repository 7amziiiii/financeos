"use client";

import { COMMON_CURRENCIES, minorToInput, parseMoneyInput } from "@financeos/core";
import { Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useApp } from "@/components/app/app-context";
import { isPlanLimit, PlanLimitNotice, type TeamInvitation, type TeamMember } from "@/components/teams/shared";
import { TeamMembers } from "@/components/teams/team-members";
import { WorkspaceDangerZone } from "@/components/teams/workspace-danger-zone";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter, DialogHeader, DialogPanel, DialogPopup, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clientApi, errorMessage } from "@/lib/api/client";
import { formatDate, isolateText } from "@/lib/i18n";
import { useLocale } from "@/lib/locale-context";
import { toast } from "@/lib/toast";
import { latinDigits } from "./digits";
import { SettingsCard } from "./settings-page";

const TIMEZONES = [
  "Asia/Dhaka",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Kuala_Lumpur",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
];

export function WorkspaceSettings({ members, invitations }: { members: TeamMember[]; invitations: TeamInvitation[] | null }) {
  const { locale, t } = useLocale();
  const { workspace, canManage } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const id = useId();
  const [name, setName] = useState(workspace.name);
  const [baseCurrency, setBaseCurrency] = useState(workspace.baseCurrency);
  const [timezone, setTimezone] = useState(workspace.timezone);
  const [fiscal, setFiscal] = useState(String(workspace.fiscalYearStartMonth));
  const [threshold, setThreshold] = useState(
    workspace.settings.reviewThreshold ? minorToInput(workspace.settings.reviewThreshold, workspace.baseCurrency) : "",
  );
  const months = Array.from({ length: 12 }, (_, index) => formatDate(new Date(Date.UTC(2020, index, 1)), locale, { month: "long", timeZone: "UTC" }));
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (params.get("new") === "1") setCreating(true);
  }, [params]);

  const save = async () => {
    const reviewThreshold = threshold.trim() ? parseMoneyInput(latinDigits(threshold), baseCurrency) : null;
    if (threshold.trim() && reviewThreshold === null) return toast.error(t("settingsDetail.invalidThreshold"));
    setSaving(true);
    try {
      await clientApi("/workspaces/current", {
        method: "PATCH",
        body: { name: name.trim(), baseCurrency, timezone, fiscalYearStartMonth: Number(fiscal), settings: { reviewThreshold } },
      });
      toast.success(t("settingsDetail.workspaceSaved"));
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SettingsCard
        title={workspace.kind === "business" ? t("settingsDetail.businessWorkspace") : t("settingsDetail.personalWorkspace")}
        description={t("settingsDetail.baseCurrencyEffect")}
        footer={
          canManage ? (
            <Button size="sm" loading={saving} onClick={() => void save()}>
              {t("settingsDetail.save")}
            </Button>
          ) : undefined
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`${id}-name`}>{t("settingsDetail.name")}</Label>
            <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} disabled={!canManage} />
          </div>
          <div className="space-y-1">
            <Label>{t("settingsDetail.reportingBaseCurrency")}</Label>
            <Select value={baseCurrency} onValueChange={(v) => typeof v === "string" && setBaseCurrency(v)} disabled={!canManage}>
              <SelectTrigger>
                <SelectValue>{baseCurrency}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {COMMON_CURRENCIES.map((code) => (
                  <SelectItem key={code} value={code}>
                    {code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{t("settingsDetail.timezone")}</Label>
            <Select value={timezone} onValueChange={(v) => typeof v === "string" && setTimezone(v)} disabled={!canManage}>
              <SelectTrigger>
                <SelectValue>{timezone}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {[...new Set([timezone, ...TIMEZONES])].map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>{t("settingsDetail.fiscalYearStart")}</Label>
            <Select value={fiscal} onValueChange={(v) => typeof v === "string" && setFiscal(v)} disabled={!canManage}>
              <SelectTrigger>
                <SelectValue>{months[Number(fiscal) - 1]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {months.map((month, index) => (
                  <SelectItem key={month} value={String(index + 1)}>
                    {month}
                    {index === 6 ? ` ${t("settingsDetail.bangladeshFiscalYear")}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor={`${id}-threshold`}>{t("settingsDetail.reviewThreshold", { currency: isolateText(baseCurrency) })}</Label>
            <Input
              id={`${id}-threshold`}
              inputMode="decimal"
              placeholder={t("settingsDetail.thresholdExample")}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              disabled={!canManage}
            />
          </div>
        </div>
      </SettingsCard>

      <TeamMembers members={members} invitations={invitations} />

      <SettingsCard title={t("settingsDetail.anotherWorkspace")} description={t("settingsDetail.anotherWorkspaceDescription")}>
        <Button size="sm" variant="outline" onClick={() => setCreating(true)}>
          <Plus className="size-3.5" /> {t("settingsDetail.newWorkspace")}
        </Button>
      </SettingsCard>
      <CreateWorkspaceDialog open={creating} onOpenChange={setCreating} />

      <WorkspaceDangerZone members={members} />
    </>
  );
}

function CreateWorkspaceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLocale();
  const router = useRouter();
  const id = useId();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"personal" | "business">("business");
  const [currency, setCurrency] = useState("BDT");
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setLimit(null);
    try {
      const workspace = await clientApi<{ id: string }>("/workspaces", { method: "POST", body: { name: name.trim(), kind, baseCurrency: currency } });
      await clientApi("/me/active-workspace", { method: "POST", body: { workspaceId: workspace.id } });
      toast.success(t("settingsDetail.workspaceCreated", { name: isolateText(name) }));
      onOpenChange(false);
      router.push("/");
      router.refresh();
    } catch (error) {
      if (isPlanLimit(error)) setLimit(error.message);
      else toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settingsDetail.newWorkspace")}</DialogTitle>
        </DialogHeader>
        <DialogPanel className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor={`${id}-name`}>{t("settingsDetail.name")}</Label>
            <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("appUi.workspaceSettings.namePlaceholder")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>{t("settingsDetail.kind")}</Label>
              <Select value={kind} onValueChange={(v) => typeof v === "string" && setKind(v as typeof kind)}>
                <SelectTrigger>
                  <SelectValue>{kind === "business" ? t("settingsDetail.business") : t("settingsDetail.personal")}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="business">{t("settingsDetail.business")}</SelectItem>
                  <SelectItem value="personal">{t("settingsDetail.personal")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>{t("settingsDetail.baseCurrency")}</Label>
              <Select value={currency} onValueChange={(v) => typeof v === "string" && setCurrency(v)}>
                <SelectTrigger>
                  <SelectValue>{currency}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {COMMON_CURRENCIES.map((code) => (
                    <SelectItem key={code} value={code}>
                      {code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {limit && <PlanLimitNotice message={limit} />}
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t("settingsDetail.cancel")}
          </Button>
          <Button size="sm" loading={busy} disabled={!name.trim()} onClick={() => void create()}>
            {t("settingsDetail.create")}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
