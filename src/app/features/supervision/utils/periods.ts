import { DAY_MS, localDateInput } from '@core/utils/format';

/** فترة بيومها الأول والأخير (yyyy-MM-dd)، كلاهما داخلها */
export interface Period {
  id: string;
  label: string;
  from: string;
  to: string;
}

/** أزرار الفترة في المؤشرات. الأشهر كاملة ولو لم تنتهِ، كما يحسبها الخادم حين لا تُرسل فترة؛ وأولها فترته هذه */
export function periods(today = new Date()): Period[] {
  const [year, month] = [today.getFullYear(), today.getMonth()];
  const quarter = month - (month % 3);
  const months = (id: string, label: string, first: number, count: number): Period => ({
    id,
    label,
    from: localDateInput(new Date(year, first, 1)),
    to: localDateInput(new Date(year, first + count, 0)),
  });
  return [
    months('month', 'هذا الشهر', month, 1),
    months('last', 'الشهر الماضي', month - 1, 1),
    months('quarter', 'هذا الربع', quarter, 3),
    months('year', 'هذه السنة', 0, 12),
  ];
}

/** ما بقي من أيام الفترة بعد اليوم؛ 0 = انتهت أو هذا آخر أيامها */
export function daysRemaining(to: string, today = new Date()): number {
  const last = Date.parse(to.slice(0, 10));
  return Math.max(0, Math.round((last - Date.parse(localDateInput(today))) / DAY_MS));
}
