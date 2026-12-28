import { paged, supervisionTest } from '../../testing/supervision-testing';
import { FindingsList } from './findings-list';

describe('FindingsList', () => {
  it('تبدأ بالمفتوحة، وما فات موعده يُقال بأيامه', () => {
    const { create, http } = supervisionTest();
    const { fixture, text, el } = create(FindingsList);
    const request = http.expectOne((r) => r.url.startsWith('/api/SupervisionFindings/GetAll'));
    expect(request.request.urlWithParams).toContain('status=1');
    request.flush(
      paged([
        {
          id: 90,
          refNumber: 3,
          projectName: 'مدرسة',
          contractNumber: '15',
          description: 'تشقق',
          priority: 1,
          priorityName: 'عاجلة',
          status: 1,
          statusName: 'مفتوحة',
          dueDate: '2026-12-20T00:00:00',
          isOverdue: true,
          overdueDays: 8,
        },
      ]),
    );
    fixture.detectChanges();
    expect(text()).toContain('فات منذ 8');
    expect(el.querySelector('a.number')!.getAttribute('href')).toBe('/supervision/findings/90');
  });
});
