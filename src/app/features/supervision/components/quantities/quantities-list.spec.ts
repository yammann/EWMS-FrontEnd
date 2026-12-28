import { paged, supervisionTest } from '../../testing/supervision-testing';
import { quantityFixture } from '../../testing/report-fixtures';
import { QuantitiesList } from './quantities-list';

describe('QuantitiesList', () => {
  it('محاضر العقد وحده في صفحته، والسطر يقول إن كمياته لم تُدخل', () => {
    const { create, http } = supervisionTest();
    const { fixture, text, el } = create(QuantitiesList, {
      contract: { id: 12, number: '15', title: 'الأعمال المدنية', branchId: 1, status: 4 },
    });
    const request = http.expectOne((r) =>
      r.url.startsWith('/api/SupervisionQuantityReports/GetAll'),
    );
    expect(request.request.urlWithParams).toContain('contractId=12');
    request.flush(paged([quantityFixture({ linesCount: 0 })]));
    fixture.detectChanges();
    expect(text()).toContain('لم تُدخل بعد');
    expect(el.querySelector('a.number')!.getAttribute('href')).toBe('/supervision/quantities/340');
  });
});
