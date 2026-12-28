import { SelectItem } from '@shared/ui/search-select';
import { priceMatchFixture } from '../../testing/price-match-fixture';
import { quantityFixture } from '../../testing/report-fixtures';
import { paged, supervisionTest } from '../../testing/supervision-testing';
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
    c.findReports('P04').subscribe((options) => (found = options));
    const search = http.expectOne((r) =>
      r.url.startsWith('/api/SupervisionQuantityReports/GetAll'),
    );
    expect(search.request.urlWithParams).toContain('contractId=12');
    expect(search.request.urlWithParams).toContain('status=3');
    search.flush(paged([quantityFixture()]));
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
