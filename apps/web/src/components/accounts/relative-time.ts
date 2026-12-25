import { latinDigitsLocale } from "@financeos/core";
export function relativeTime(iso: string, locale: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  // Counting seconds would differ between the server's HTML and the browser a moment later.
  const [amount, unit] =
    seconds < 60
      ? [0, "second"]
      : seconds < 3_600
        ? [Math.round(seconds / 60), "minute"]
        : seconds < 86_400
          ? [Math.round(seconds / 3_600), "hour"]
          : seconds < 2_592_000
            ? [Math.round(seconds / 86_400), "day"]
            : seconds < 31_536_000
              ? [Math.round(seconds / 2_592_000), "month"]
              : [Math.round(seconds / 31_536_000), "year"];
  return new Intl.RelativeTimeFormat(latinDigitsLocale(locale), { numeric: "auto" }).format(-amount, unit as Intl.RelativeTimeFormatUnit);
}
