import { liabilitiesUi } from "./ar-PS/liabilities-ui";
import { holdingsUi } from "./ar-PS/holdings-ui";
import { businessUi } from "./ar-PS/business-ui";
import { billingUi } from "./ar-PS/billing-ui";
import { adminUi } from "./ar-PS/admin-ui";
import { subscriptionsUi } from "./ar-PS/subscriptions-ui";
import { planningUi } from "./ar-PS/planning-ui";
import { appUi } from "./ar-PS/app-ui";
import { base } from "./ar-PS/base";
import { money } from "./ar-PS/money";
import { planning } from "./ar-PS/planning";
import { publicMessages } from "./ar-PS/public";
import { shell } from "./ar-PS/shell";
import { settingsMessages } from "./ar-PS/settings";
import { admin } from "./ar-PS/admin";
import { business } from "./ar-PS/business";
import { wealth } from "./ar-PS/wealth";
import { ai } from "./ar-PS/ai";
import { routes } from "./ar-PS/routes";
import { settingsDetail } from "./ar-PS/settings-detail";
import { integrations } from "./ar-PS/integrations";
import { en } from "./en";

export const arPS: DeepPartial<typeof en> = { ...base, money, planning, public: publicMessages, shell, ...settingsMessages, admin, business, wealth, ai, routes, ...settingsDetail, integrations, liabilitiesUi, holdingsUi, businessUi, billingUi, adminUi, subscriptionsUi, planningUi, appUi };

type DeepPartial<T> = T extends string ? string : { [K in keyof T]?: DeepPartial<T[K]> };
