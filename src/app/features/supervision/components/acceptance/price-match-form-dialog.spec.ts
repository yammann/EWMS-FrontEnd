import { SelectItem } from '@shared/ui/search-select';
import { priceMatchFixture } from '../../testing/price-match-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { PriceMatchFormDialog } from './price-match-form-dialog';

const contract = { id: 12, number: '15', title: 'الأعمال المدنية' };

describe('PriceMatchFormDialog', () => {
  it('الجديدة: عدد الكشوف إلزامي، وتقرير الكميات يختاره الخادم إن تُرك', () => {
    const { create, sent, http } = supervisionTest();
    const { c, text, fixture } = create(PriceMatchFormDialog, { contract });
    expect(text()).toContain('آخر حصر فعلي مؤرشف');
    c.form.patchValue({ documentDate: '2026-12-26' });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('عدد صحيح من 0 إلى 1000');
    c.form.patchValue({ statementsCount: 0 });
    c.save();
    expect(sent('POST', 'SupervisionPriceMatches/Create').request.body).toEqual({
      contractId: 12,
      paperNumber: null,
      documentDate: '2026-12-26',
      quantityReportId: null,
      statementsCount: 0,
      finalStatementNumber: null,
      finalStatementDate: null,
      summary: null,
      lines: null,
      rowVersion: null,
    });
  });

  it('التعديل يبقي كميات الكشوف، ويُختار غير تقريره من محاضر العقد المؤرشفة', () => {
    const { create, sent, http } = supervisionTest();
    const { c } = create(PriceMatchFormDialog, { match: priceMatchFixture() });
    let found: readonly SelectItem[] = [];
    c.findReports('p04').subscribe((options) => (found = options));
    http.expectOne('/api/SupervisionQuantityReports/Pick/12').flush([
      { id: 340, number: 'P04-1', periodTo: '2026-12-20T00:00:00', kindName: 'حصر فعلي' },
      { id: 341, number: 'Q-2', periodTo: '2026-12-21T00:00:00' },
    ]);
    // الرقم يُصفّى في الواجهة، فالخادم يعيدها كلها
    expect(found.map((x) => x.value)).toEqual([340]);
    c.save();
    expect(sent('PUT', 'SupervisionPriceMatches/Update/43').request.body).toMatchObject({
      quantityReportId: 340,
      statementsCount: 6,
      finalStatementNumber: '6',
      lines: null,
      rowVersion: 'v1',
    });
  });
});
