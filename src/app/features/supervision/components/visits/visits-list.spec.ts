import { paged, supervisionTest } from '../../testing/supervision-testing';
import { visitFixture } from '../../testing/visit-fixture';
import { VisitsList } from './visits-list';

const URL = '/api/SupervisionVisits/GetAll';

describe('VisitsList', () => {
  it('الأقسام السريعة تطلب ما يلزمها من الخادم', async () => {
    vi.useFakeTimers();
    const { create, http } = supervisionTest();
    const { fixture, button } = create(VisitsList);
    http.expectOne((r) => r.url.startsWith(URL)).flush(paged([]));
    const ask = (label: string) => {
      button(label)!.click();
      fixture.detectChanges();
      vi.advanceTimersByTime(400);
      return http.expectOne((r) => r.url.startsWith(URL)).request.urlWithParams;
    };
    expect(ask('زياراتي')).toContain('mine=true');
    expect(ask('تنتظر النتائج')).toContain('state=2');
    expect(ask('تنتظر الأرشفة')).toContain('state=3');
    vi.useRealTimers();
  });

  it('من يرى زياراته وحدها لا يُعرض عليه «زياراتي»', () => {
    const { create } = supervisionTest({ permissions: ['EnterSupervisionVisitResults'] });
    const { button } = create(VisitsList);
    expect(button('زياراتي')).toBeUndefined();
    expect(button('تنتظر النتائج')).toBeDefined();
  });

  it('السطر يقول من خرج وما فُتح وما تأخر', () => {
    const { create, answer } = supervisionTest();
    const { fixture, text, el } = create(VisitsList);
    answer(
      'SupervisionVisits/GetAll',
      paged([visitFixture(), visitFixture({ enteredAt: null, resultsOverdue: true, state: 2 })]),
    );
    fixture.detectChanges();
    expect(text()).toContain('مهندسة الإشراف');
    expect(text()).toContain('فحوص غير مطابقة: 1');
    expect(text()).toContain('مضت مهلة إدخال النتائج');
    expect(el.querySelector('a.number')!.getAttribute('href')).toBe('/supervision/visits/30');
  });
});
