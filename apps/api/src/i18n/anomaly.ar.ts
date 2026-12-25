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
  [/^(.+) spending is ([\d.]+)% above normal$/, (m) => `صرفت على ${m[1]} أكثر من المعتاد بنسبة ${m[2]}%`],
  [
    /^(.+): (.+?) (so far in|in) (.+?), against a (\d+)-month average of (.+)\.$/,
    (m) => `${m[1]}: ${m[2]} ${m[3] === "in" ? "في" : "حتى الآن في"} ${month(m[4] as string)}، والمعتاد في الشهر حوالي ${m[6]} (متوسط ${m[5]} أشهر).`,
  ],
  [/^Unusually large payment to (.+)$/, (m) => `دفعة أكبر من المعتاد إلى ${m[1]}`],
  [/^(.+) on (\S+); payments to (.+) are usually around (.+)\.$/, (m) => `${m[1]} في ${m[2]}. عادةً تدفع إلى ${m[3]} حوالي ${m[4]}.`],
  [/^Large first payment to (.+)$/, (m) => `أول دفعة إلى ${m[1]}، وهي كبيرة`],
  [/^(.+) is more than twice your usual largest expenses \((.+)\)\.$/, (m) => `${m[1]} أكثر من ضعف أكبر مبلغ تدفعه عادةً (${m[2]}).`],
  [/^Revenue down ([\d.]+)% in (.+)$/, (m) => `نقصت الإيرادات بنسبة ${m[1]}% في ${month(m[2] as string)}`],
  [/^(.+) against a 3-month average of (.+)\.$/, (m) => `وصلك ${m[1]}، والمعتاد حوالي ${m[2]} في الشهر.`],
];

export function anomalyArabic(original: string): string {
  // The detector's stand-ins for a missing name.
  const sentence = original.replaceAll("an unnamed payee", "جهة بلا اسم").replace(/^A project(?= spending|:)/, "أحد المشاريع");
  for (const [pattern, render] of RULES) {
    const match = pattern.exec(sentence);
    if (match) return render(match as unknown as string[]);
  }
  return sentence;
}
