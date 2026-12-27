/** سقف مجموع أوزان مراحل المشروع، ومجموع أوزان مهام كل مرحلة (StudyRules.EnsureWeightTotal في الخادم، 2026-12-20) */
export const MAX_WEIGHT_TOTAL = 100;

export interface WeightBudget {
  /** مجموع أوزان الباقي (دون العنصر المعدَّل) */
  used: number;
  /** ما بقي منه حتى 100 */
  available: number;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function weightBudget(others: readonly number[]): WeightBudget {
  const used = round(others.reduce((sum, w) => sum + w, 0));
  return { used, available: Math.max(0, round(MAX_WEIGHT_TOTAL - used)) };
}

/** الخادم يفحص السقف عند زيادة الوزن فقط: الوزن المحفوظ أو أقل منه مقبول ولو تجاوز المجموع 100 (بيانات أقدم من السقف) */
export function exceedsBudget(weight: number, budget: WeightBudget, saved = 0): boolean {
  return weight > saved && weight > budget.available;
}

/** تلميح تحت حقل الوزن */
export function budgetHint(budget: WeightBudget): string {
  return budget.available > 0
    ? `المتاح ${budget.available}% (المستخدَم ${budget.used}% من ${MAX_WEIGHT_TOTAL}%)`
    : `لا وزن متاح: المستخدَم ${budget.used}% من ${MAX_WEIGHT_TOTAL}%`;
}
