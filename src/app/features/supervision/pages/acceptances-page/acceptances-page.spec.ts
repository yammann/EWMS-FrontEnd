import { TestBed } from '@angular/core/testing';
import { acceptanceFixture } from '../../testing/acceptance-fixture';
import { evaluationFixture } from '../../testing/evaluation-fixture';
import { handoverFixture } from '../../testing/handover-fixture';
import { penaltyFixture } from '../../testing/penalty-fixture';
import { priceMatchFixture } from '../../testing/price-match-fixture';
import { qualityFixture } from '../../testing/quality-fixture';
import { paged, supervisionTest } from '../../testing/supervision-testing';
import { AcceptancesPage } from './acceptances-page';

describe('AcceptancesPage', () => {
  it('تقارير الجودة بتقييمها وملاحظاتها، ورابط كل تقرير صفحته', () => {
    const t = supervisionTest({ query: { tab: 'quality' } });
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

  it('محاضر الاستلام أول التبويبات: قرار اللجنة والضمان، وتصفية النوع', () => {
    const t = supervisionTest();
    const { fixture, text, el, button } = t.create(AcceptancesPage);
    t.answer('SupervisionLookups/Enums', {
      documentKind: [
        { value: 41, name: 'تقرير لجنة الجودة' },
        { value: 45, name: 'محضر الاستلام المؤقت' },
        { value: 48, name: 'محضر الاستلام النهائي' },
      ],
    });
    t.answer('SupervisionAcceptances/GetAll', paged([acceptanceFixture()]));
    fixture.detectChanges();
    expect(el.querySelector('td a.number')!.getAttribute('href')).toBe(
      '/supervision/acceptances/45',
    );
    expect(text()).toContain('2027/12/20');
    expect(el.querySelector('app-select[aria-label="النوع"], [aria-label="النوع"]')).not.toBeNull();
    button('محضر استلام')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-acceptance-form-dialog')!.textContent).toContain(
      'محضر استلام جديد',
    );
  });

  it('التسليم للاستثمار بنوعه ومستلمه، والتقييم بما قُيِّم منه', () => {
    const t = supervisionTest({ query: { tab: 'handovers' } });
    const { fixture, text, el } = t.create(AcceptancesPage);
    t.answer('SupervisionInvestmentHandovers/GetAll', paged([handoverFixture()]));
    fixture.detectChanges();
    expect(text()).toContain('مرحلي');
    expect(el.querySelector('td a.number')!.getAttribute('href')).toBe(
      '/supervision/investment-handovers/46',
    );
    TestBed.resetTestingModule();
    const other = supervisionTest({ query: { tab: 'evaluations' } });
    const view = other.create(AcceptancesPage);
    other.answer('SupervisionEvaluations/GetAll', paged([evaluationFixture()]));
    view.fixture.detectChanges();
    expect(view.text()).toContain('2 من 3 بنداً');
    expect(view.el.querySelector('a[href="/supervision/evaluations/new"]')).not.toBeNull();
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

  it('الغرامات بأيامها ومبلغها، وإضافتها من تبويبها', () => {
    const t = supervisionTest({ query: { tab: 'penalties' } });
    const { fixture, text, el, button } = t.create(AcceptancesPage);
    t.answer('SupervisionPenalties/GetAll', paged([penaltyFixture()]));
    fixture.detectChanges();
    expect(el.querySelector('td a.number')!.getAttribute('href')).toBe('/supervision/penalties/23');
    expect(text()).toContain('81 يوماً20%بلغت السقف');
    button('كتاب غرامة')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-penalty-form-dialog')!.textContent).toContain('اختر العقد');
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
