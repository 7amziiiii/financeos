const MONTHS: Record<string, string> = {
  January: "كانون الثاني",
  February: "شباط",
  March: "آذار",
  April: "نيسان",
  May: "أيار",
  June: "حزيران",
  July: "تموز",
  August: "آب",
  September: "أيلول",
  October: "تشرين الأول",
  November: "تشرين الثاني",
  December: "كانون الأول",
};
const month = (text: string) => text.replace(/^[A-Z][a-z]+/, (name) => MONTHS[name] ?? name);

// The finance engine writes these sentences in English from fixed templates (@financeos/core, intelligence.ts).
const RULES: Array<[RegExp, (m: string[]) => string]> = [
  [/^(.+) spending is ([\d.]+)% above normal$/, (m) => `الإنفاق على ${m[1]} أعلى من المعتاد بنسبة ${m[2]}%`],
  [
    /^(.+): (.+?) (so far in|in) (.+?), against a (\d+)-month average of (.+)\.$/,
    (m) => `${m[1]}: ${m[2]} ${m[3] === "in" ? "في" : "حتى الآن في"} ${month(m[4] as string)}، مقابل متوسط ${m[5]} أشهر قدره ${m[6]}.`,
  ],
  [/^Unusually large payment to (.+)$/, (m) => `دفعة كبيرة بشكل غير معتاد إلى ${m[1]}`],
  [/^(.+) on (\S+); payments to (.+) are usually around (.+)\.$/, (m) => `${m[1]} في ${m[2]}؛ الدفعات إلى ${m[3]} تكون عادةً بحدود ${m[4]}.`],
  [/^Large first payment to (.+)$/, (m) => `دفعة أولى كبيرة إلى ${m[1]}`],
  [/^(.+) is more than twice your usual largest expenses \((.+)\)\.$/, (m) => `${m[1]} أكثر من ضعف أكبر مصروفاتك المعتادة (${m[2]}).`],
  [/^Revenue down ([\d.]+)% in (.+)$/, (m) => `تراجعت الإيرادات بنسبة ${m[1]}% في ${m[2]}`],
  [/^(.+) against a 3-month average of (.+)\.$/, (m) => `${m[1]} مقابل متوسط 3 أشهر قدره ${m[2]}.`],
];

export function anomalyArabic(original: string): string {
  // The detector's stand-ins for a missing name.
  const sentence = original.replaceAll("an unnamed payee", "جهة غير مسمّاة").replace(/^A project(?= spending|:)/, "أحد المشاريع");
  for (const [pattern, render] of RULES) {
    const match = pattern.exec(sentence);
    if (match) return render(match as unknown as string[]);
  }
  return sentence;
}
