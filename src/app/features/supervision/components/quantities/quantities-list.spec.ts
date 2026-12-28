import { paged, supervisionTest } from '../../testing/supervision-testing';
import { quantityFixture, surveyFixture } from '../../testing/report-fixtures';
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

  it('الحصر الفعلي يُميَّز في القائمة ويُصفّى وحده', () => {
    vi.useFakeTimers();
    const { create, answer, http } = supervisionTest();
    const { c, fixture, text } = create(QuantitiesList);
    answer('SupervisionLookups/Enums', {
      documentKind: [
        { value: 5, name: 'محضر حصر الكميات' },
        { value: 41, name: 'تقرير لجنة الجودة' },
        { value: 42, name: 'الحصر الفعلي' },
      ],
    });
    answer('SupervisionQuantityReports/GetAll', paged([surveyFixture()]));
    fixture.detectChanges();
    expect(text()).toContain('حصر فعلي');
    expect(c.kinds().map((k) => k.value)).toEqual([5, 42]);
    c.kind.set(42);
    fixture.detectChanges();
    vi.advanceTimersByTime(400);
    const { request } = http.expectOne((r) => r.url.includes('SupervisionQuantityReports/GetAll'));
    expect(request.urlWithParams).toContain('kind=42');
    vi.useRealTimers();
  });
});
