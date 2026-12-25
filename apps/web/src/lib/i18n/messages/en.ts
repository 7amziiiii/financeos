import { base } from "./en/base";
import { money } from "./en/money";
import { planning } from "./en/planning";
import { publicMessages } from "./en/public";
import { shell } from "./en/shell";
import { settingsMessages } from "./en/settings";
import { admin } from "./en/admin";
import { business } from "./en/business";
import { wealth } from "./en/wealth";
import { ai } from "./en/ai";
import { routes } from "./en/routes";
import { settingsDetail } from "./en/settings-detail";
import { integrations } from "./en/integrations";

export const en = { ...base, money, planning, public: publicMessages, shell, ...settingsMessages, admin, business, wealth, ai, routes, ...settingsDetail, integrations } as const;
