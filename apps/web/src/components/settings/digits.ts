/**
 * What an Arabic keyboard types, as the parsers read it: Arabic-Indic digits become 0-9,
 * the Arabic decimal mark a dot, and the Arabic comma and thousands mark a comma.
 */
export function latinDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(/\u066b/g, ".")
    .replace(/[\u060c\u066c]/g, ",");
}

/** What is kept of a six-digit sign-in code as it is typed: digits, and the space some apps put in the middle. */
export function codeDigits(text: string): string {
  return latinDigits(text).replace(/[^\d ]/g, "");
}

/** "45, 30, 7" (or "٤٥، ٣٠، ٧") to days; null when one of them is not a whole number from 0 to 365. */
export function parseReminderDays(text: string): number[] | null {
  const days = latinDigits(text)
    .split(/[,\s]+/)
    .filter(Boolean)
    .map(Number);
  if (days.some((day) => !Number.isInteger(day) || day < 0 || day > 365)) return null;
  return [...new Set(days)].sort((a, b) => b - a);
}
