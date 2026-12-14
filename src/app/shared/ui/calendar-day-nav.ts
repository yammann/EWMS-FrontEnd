/**
 * لوحة المفاتيح في شبكة التقويم الشهري (MonthCalendar و TaskCalendar): رقم كل يوم زر،
 * وزر واحد فقط يصله Tab (roving tabindex)، والأسهم تنقل بين الأيام — RTL: اليسار هو اليوم التالي.
 */
const STEP: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: 7, ArrowUp: -7 };

export function moveDayFocus(event: KeyboardEvent, index: number) {
  const step = STEP[event.key];
  if (!step) return;
  const grid = (event.currentTarget as HTMLElement).closest('.grid');
  const next = grid?.querySelectorAll<HTMLElement>('.num')[index + step];
  if (!next) return;
  event.preventDefault();
  next.focus();
}

/** اليوم الذي يصله Tab: أول المفضَّلين الموجود في الشبكة (المُركَّز ثم المحدد)، وإلا اليوم الحالي، وإلا أول الشهر */
export function tabDayKey(
  cells: readonly { key: string; inMonth: boolean; today: boolean }[],
  ...preferred: (string | null)[]
): string | null {
  for (const k of preferred) if (k && cells.some((c) => c.key === k)) return k;
  return (cells.find((c) => c.today && c.inMonth) ?? cells.find((c) => c.inMonth))?.key ?? null;
}
