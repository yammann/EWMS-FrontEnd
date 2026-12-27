import { budgetHint, exceedsBudget, weightBudget } from './weights';

describe('weights cap (مجموع الأوزان ≤ 100%)', () => {
  it('computes what is left of 100 without float noise', () => {
    expect(weightBudget([])).toEqual({ used: 0, available: 100 });
    expect(weightBudget([33.3, 33.3, 33.3])).toEqual({ used: 99.9, available: 0.1 });
    expect(weightBudget([60, 59])).toEqual({ used: 119, available: 0 });
  });

  it('rejects an increase over the cap only', () => {
    const budget = weightBudget([80]);
    expect(exceedsBudget(20, budget)).toBe(false);
    expect(exceedsBudget(20.5, budget)).toBe(true);
    // بيانات أقدم من السقف: 79 + 40 = 119، يُقبل إبقاء الوزن أو إنقاصه لا زيادته
    const old = weightBudget([79]);
    expect(exceedsBudget(40, old, 40)).toBe(false);
    expect(exceedsBudget(30, old, 40)).toBe(false);
    expect(exceedsBudget(41, old, 40)).toBe(true);
  });

  it('says what is available, or that nothing is', () => {
    expect(budgetHint(weightBudget([65]))).toBe('المتاح 35% (المستخدَم 65% من 100%)');
    expect(budgetHint(weightBudget([100]))).toContain('لا وزن متاح');
  });
});
