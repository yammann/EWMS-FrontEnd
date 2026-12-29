import { missingProgress } from './project-progress';

const contract = (over: object = {}) => ({
  status: 4,
  currency: 1,
  usdToSypRate: null as number | null,
  number: '41/ع',
  title: 'الأعمال المدنية',
  followUp: { progressPercent: 55 as number | null },
  ...over,
});
const lira = (over: object = {}) =>
  contract({
    status: 2,
    currency: 2,
    number: '42/ع',
    followUp: { progressPercent: null },
    ...over,
  });

describe('missingProgress', () => {
  it('names the dollar contract whose rate is missing among mixed currencies', () => {
    const why = missingProgress([contract(), lira()]);
    expect(why).toContain('لا سعر صرف في العقد 41/ع،');
    const two = missingProgress([contract(), contract({ number: '43/ع' }), lira()]);
    expect(two).toContain('العقود 41/ع، 43/ع،');
  });

  it('does not blame the rate when one currency counts, or when it is written', () => {
    expect(missingProgress([contract(), contract({ number: '43/ع' })])).toBe('');
    expect(missingProgress([contract({ usdToSypRate: 11500 }), lira()])).toBe('');
    // المفسوخ وقيد الإعداد لا يدخلان المتوسط، فلا تختلط بهما العملات
    expect(missingProgress([contract(), lira({ status: 1 }), lira({ status: 8 })])).toBe('');
  });

  it('says when nothing is signed or measured yet, and nothing while the contracts are unknown', () => {
    expect(missingProgress([contract({ status: 1 })])).toContain('لا عقد موقّعاً');
    expect(missingProgress([lira(), lira()])).toBe('لا نسبة إنجاز بعد');
    expect(missingProgress([])).toBe('');
  });
});
