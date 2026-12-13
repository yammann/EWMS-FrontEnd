/* =====================================================
 * أدوات محاور ونسب لرسوم لوحة مؤشرات الدراسات (study-gauge وstudy-stacked-columns وstudy-pie وstudy-cost-bars).
 * الرسوم مطابقة للوحة المعتمدة (Power BI): مؤشر نصف دائري، أعمدة مكدسة عمودية،
 * مخطط دائري، وأعمدة أفقية. بلا مكتبة رسوم؛ الألوان من رموز --study-* و--geo-N في _tokens.scss.
 * محاور الرسوم من اليسار إلى اليمين كما في اللوحة المعتمدة (dir="ltr")، والنصوص عربية.
 * ===================================================== */

export const percent = (part: number, whole: number, digits = 1) => {
  if (!whole) return '0%';
  const f = 10 ** digits;
  return `${Math.round((part / whole) * 100 * f) / f}%`;
};

/** خطوة محور «مقروءة» (1 أو 2 أو 5 × 10^n) بحيث لا تزيد العلامات عن steps تقريباً */
export function niceStep(max: number, steps: number): number {
  if (max <= 0) return 1;
  const raw = max / steps;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/** مبلغ بالملايين كما في اللوحة المعتمدة: 182M */
export const millions = (value: number) =>
  `${Math.round(value / 1_000_000).toLocaleString('en-US')}M`;
