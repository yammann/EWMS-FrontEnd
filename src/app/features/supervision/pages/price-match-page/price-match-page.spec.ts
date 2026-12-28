import { TestBed } from '@angular/core/testing';
import { priceMatchFixture } from '../../testing/price-match-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { PriceMatchPage } from './price-match-page';

describe('PriceMatchPage', () => {
  function open(match = priceMatchFixture(), permissions?: string[]) {
    const t = supervisionTest({ id: 43, permissions });
    const view = t.create(PriceMatchPage);
    t.answer('SupervisionPriceMatches/Get/43', match);
    view.fixture.detectChanges();
    const rows = () => [...view.el.querySelectorAll('tbody tr')].map((tr) => tr.textContent ?? '');
    return { ...t, ...view, rows };
  }

  it('الخلاصة: ما يُحسم وما يُضاف والصافي، ومراجعها', () => {
    const { text, el } = open();
    expect(text()).toContain('صافي التعديلحسم 50');
    expect(text()).toContain('يُحسم من المقاول100');
    expect(text()).toContain('بالكميات المعتمدة والأسعار الآن');
    expect(el.querySelector('a[href="/supervision/quantities/340"]')).not.toBeNull();
    TestBed.resetTestingModule();
    const sent = open(priceMatchFixture({ net: 0 }, { canEdit: false, status: 2 }));
    expect(sent.text()).toContain('لا فرق');
    expect(sent.text()).toContain('كما أُرسلت للتوقيع');
    expect(sent.button('استيراد')).toBeUndefined();
  });

  it('تصفية البنود المختلفة وحدها', () => {
    const { rows, el, fixture } = open();
    expect(rows()).toHaveLength(3);
    expect(rows()[0]).toContain('حسم 100');
    expect(rows()[1]).toContain('إضافة 50');
    el.querySelector<HTMLInputElement>('.inline-field input')!.click();
    fixture.detectChanges();
    expect(rows()).toHaveLength(2);
  });

  it('الملاحظات المفتوحة توقف الإرسال برابط إليها لمن يراها', () => {
    const blocked = priceMatchFixture(
      {},
      { submitBlockedReason: 'على العقد ملاحظات مفتوحة (3) — تُغلق بزيارة ودليل' },
    );
    const link = 'a[href="/supervision/contracts/12?tab=findings"]';
    expect(open(blocked).el.querySelector(link)).not.toBeNull();
    TestBed.resetTestingModule();
    const pricing = open(blocked, ['ViewSupervisionPriceMatches']);
    expect(pricing.text()).toContain('ملاحظات مفتوحة (3)');
    expect(pricing.el.querySelector(link)).toBeNull();
    // بلا صلاحية الحصر: رقم التقرير بلا رابط
    expect(pricing.el.querySelector('a[href="/supervision/quantities/340"]')).toBeNull();
  });
});
