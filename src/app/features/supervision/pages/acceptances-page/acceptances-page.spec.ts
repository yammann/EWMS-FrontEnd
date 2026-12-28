import { priceMatchFixture } from '../../testing/price-match-fixture';
import { qualityFixture } from '../../testing/quality-fixture';
import { paged, supervisionTest } from '../../testing/supervision-testing';
import { AcceptancesPage } from './acceptances-page';

describe('AcceptancesPage', () => {
  it('تقارير الجودة بتقييمها وملاحظاتها، ورابط كل تقرير صفحته', () => {
    const t = supervisionTest();
    const { fixture, text, el } = t.create(AcceptancesPage);
    t.answer(
      'SupervisionQualityReports/GetAll',
      paged([qualityFixture({ conformingCount: 4, severeCount: 1, closedFindingsCount: 1 })]),
    );
    fixture.detectChanges();
    expect(el.querySelector('td a.number')!.getAttribute('href')).toBe(
      '/supervision/quality-reports/30',
    );
    expect(text()).toContain('مطابق 4');
    expect(el.querySelector('.sub.late')!.textContent).toContain('غير مطابق 2');
    expect(text()).toContain('أُغلق منها 1');
  });

  it('مطابقة الكشوف: الفروق والصافي، وإضافتها من تبويبها', () => {
    const t = supervisionTest({ query: { tab: 'prices' } });
    const { fixture, text, el, button } = t.create(AcceptancesPage);
    t.answer('SupervisionPriceMatches/GetAll', paged([priceMatchFixture()]));
    fixture.detectChanges();
    expect(el.querySelector('td a.number')!.getAttribute('href')).toBe(
      '/supervision/price-matches/43',
    );
    expect(text()).toContain('2من 3 بنداً');
    expect(text()).toContain('حسم 50');
    button('مطابقة كشوف')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-price-match-form-dialog')!.textContent).toContain(
      'مطابقة كشوف جديدة',
    );
  });

  it('زر الإضافة لمن يملكها وحده، والقائمة الفارغة تقول ما يُكتب فيها', () => {
    const t = supervisionTest({ permissions: ['ViewSupervisionQualityReports'] });
    const { fixture, text, el } = t.create(AcceptancesPage);
    t.answer('SupervisionQualityReports/GetAll', paged([]));
    fixture.detectChanges();
    expect(text()).toContain('لا تقارير جودة بعد');
    expect(el.querySelector('a[href="/supervision/quality-reports/new"]')).toBeNull();
  });
});
