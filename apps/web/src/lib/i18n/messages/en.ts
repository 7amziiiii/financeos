import { admin } from "./en/admin";
import { adminUi } from "./en/admin-ui";
import { ai } from "./en/ai";
import { appUi } from "./en/app-ui";
import { base } from "./en/base";
import { billingUi } from "./en/billing-ui";
import { business } from "./en/business";
import { businessUi } from "./en/business-ui";
import { holdingsUi } from "./en/holdings-ui";
import { integrations } from "./en/integrations";
import { liabilitiesUi } from "./en/liabilities-ui";
import { money } from "./en/money";
import { planning } from "./en/planning";
import { planningUi } from "./en/planning-ui";
import { publicMessages } from "./en/public";
import { routes } from "./en/routes";
import { settingsMessages } from "./en/settings";
import { settingsDetail } from "./en/settings-detail";
import { shell } from "./en/shell";
import { subscriptionsUi } from "./en/subscriptions-ui";
import { wealth } from "./en/wealth";

export const en = {
  ...base,
  money,
  planning,
  public: publicMessages,
  shell,
  ...settingsMessages,
  admin,
  business,
  wealth,
  ai,
  routes,
  ...settingsDetail,
  integrations,
  liabilitiesUi,
  holdingsUi,
  businessUi,
  billingUi,
  adminUi,
  subscriptionsUi,
  planningUi,
  appUi,
} as const;
