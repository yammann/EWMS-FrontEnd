import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { priceMatchFixture } from '../../testing/price-match-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { PriceMatchEntryPage } from './price-match-entry-page';

describe('PriceMatchEntryPage', () => {
  function open(match = priceMatchFixture()) {
    const t = supervisionTest({ id: 43 });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(PriceMatchEntryPage);
    t.answer('SupervisionPriceMatches/Get/43?allItems=true', match);
    view.fixture.detectChanges();
    return { ...t, ...view, navigate, rows: view.c.form.controls.lines.controls };
  }

  it('الفرق وقيمته أثناء الكتابة: ما زاد في الكشوف يُحسم، وما نقص يُضاف', () => {
    const { c, rows, text, fixture } = open();
    expect(c.writtenCount()).toBe(2);
    rows[0].patchValue({ statements: 100.5 });
    rows[1].patchValue({ statements: 2 });
    fixture.detectChanges();
    expect(c.difference(rows[0])).toBe(-0.5);
    expect(text()).toContain('حسم 5');
    expect(text()).toContain('إضافة 30');
    expect(c.writtenCount()).toBe(3);
  });

  it('يُرسل ما كُتب وحده مع بيانات المطابقة، ثم يعود إليها', () => {
    const { c, rows, sent, navigate } = open();
    rows[0].patchValue({ statements: null });
    rows[1].patchValue({ note: 'لم يرد في الكشوف' });
    c.save();
    const request = sent('PUT', 'SupervisionPriceMatches/Update/43');
    expect(request.request.body).toMatchObject({
      quantityReportId: 340,
      statementsCount: 6,
      finalStatementDate: '2026-12-10',
      rowVersion: 'v1',
      lines: [
        { contractItemId: 502, statementsQuantity: null, note: 'لم يرد في الكشوف' },
        { contractItemId: 503, statementsQuantity: 45, note: 'مطابق' },
      ],
    });
    request.flush(priceMatchFixture());
    expect(navigate).toHaveBeenCalledWith(['/supervision/price-matches', 43]);
  });

  it('كمية خاطئة توقف الحفظ باسم بندها، والبحث لا يخفيها', () => {
    const { c, rows, http, fixture, text } = open();
    c.find('A3');
    fixture.detectChanges();
    expect(c.lines.shownCount()).toBe(1);
    rows[0].patchValue({ statements: -1 });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'PUT');
    expect(text()).toContain('راجع كمية البند A1');
    expect(c.lines.shownCount()).toBe(3);
  });

  it('مطابقة أُرسلت للتوقيع لا تُفتح شبكتها', () => {
    const { navigate, c } = open(priceMatchFixture({}, { canEdit: false }));
    expect(navigate).toHaveBeenCalledWith(['/supervision/price-matches', 43]);
    expect(c.lines.count()).toBe(0);
  });
});
