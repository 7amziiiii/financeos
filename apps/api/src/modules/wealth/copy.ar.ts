/** A number of days after "متأخر": the Arabic noun changes with the count. */
export function daysAr(count: number): string {
  if (count === 1) return "يوماً واحداً";
  if (count === 2) return "يومين";
  const rest = count % 100;
  if (rest >= 3 && rest <= 10) return `${count} أيام`;
  return `${count} ${rest >= 11 ? "يوماً" : "يوم"}`;
}
