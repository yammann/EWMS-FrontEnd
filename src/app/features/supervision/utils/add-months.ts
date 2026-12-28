/** «2026-01-31» + 1 = «2026-02-28»: اليوم نفسه، أو آخر الشهر إن لم يكن فيه (كحساب الخادم) */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
