import { base } from "./ar-PS/base";
import { money } from "./ar-PS/money";
import { planning } from "./ar-PS/planning";
import { publicMessages } from "./ar-PS/public";
import { shell } from "./ar-PS/shell";
import { settingsMessages } from "./ar-PS/settings";
import { en } from "./en";

export const arPS: DeepPartial<typeof en> = { ...base, money, planning, public: publicMessages, shell, ...settingsMessages };

type DeepPartial<T> = T extends string ? string : { [K in keyof T]?: DeepPartial<T[K]> };
