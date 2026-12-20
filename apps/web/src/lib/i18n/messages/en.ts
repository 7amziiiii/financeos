import { base } from "./en/base";
import { money } from "./en/money";
import { planning } from "./en/planning";
import { publicMessages } from "./en/public";
import { shell } from "./en/shell";
import { settingsMessages } from "./en/settings";

export const en = { ...base, money, planning, public: publicMessages, shell, ...settingsMessages } as const;
