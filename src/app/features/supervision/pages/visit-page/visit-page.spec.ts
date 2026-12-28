import { supervisionTest } from '../../testing/supervision-testing';
import { visitFixture } from '../../testing/visit-fixture';
import { VisitPage } from './visit-page';

describe('VisitPage', () => {
  function open(visit = visitFixture(), permissions?: string[]) {
    const t = supervisionTest({ id: 30, permissions });
    const view = t.create(VisitPage);
    t.answer('SupervisionVisits/Get/30', visit);
    const photo = {
      id: 5,
      findingId: 90,
      fileName: 'crack.jpg',
      caption: 'الشق',
      previewable: true,
    };
    t.answer('SupervisionAttachments/ByOwner', [photo, { id: 6, findingId: null, fileName: 'x' }]);
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('الدورة تبيّن أن النتائج أُدخلت وتنتظر صورة الورقة، والصورة تحت ملاحظتها', () => {
    const { el, text, c } = open();
    const steps = [...el.querySelectorAll('app-step-track li')].map((li) => li.className);
    expect(steps).toEqual(['done', 'done', 'current', 'next']);
    expect(el.querySelector('app-finding-photos')!.textContent).toContain('الشق');
    expect(text()).toContain('لم تتابعها هذه الزيارة');
    expect(c.linkable().map((f) => f.refNumber)).toEqual([1, 2, 3]);
  });

  it('قبل الخروج: الملاحظات المفتوحة، وزر إدخال النتائج، بلا أقسام فارغة', () => {
    const visit = visitFixture(
      {
        enteredAt: null,
        visitedAt: null,
        state: 2,
        findings: [],
        checks: [],
        followUps: [],
        resultsOverdue: true,
      },
      { resultsEntered: false },
    );
    const { el, text } = open(visit);
    expect(text()).toContain('إدخال النتائج');
    expect(text()).toContain('مضت مهلة إدخال النتائج');
    expect(text()).toContain('تُتابَع في هذه الزيارة');
    expect(text()).not.toContain('لم تُسجَّل فحوص');
    expect([...el.querySelectorAll('app-step-track li')].map((li) => li.className)).toEqual([
      'done',
      'current',
      'next',
      'next',
    ]);
  });

  it('الإلغاء بسبب', () => {
    const { button, c, sent, fixture } = open(visitFixture({ canCancel: true }));
    button('إلغاء الزيارة')!.click();
    fixture.detectChanges();
    c.cancel(c.page.record()!, 'تعذّر الوصول');
    expect(sent('PUT', 'SupervisionVisits/Cancel/30').request.body).toEqual({
      reason: 'تعذّر الوصول',
      rowVersion: 'v1',
    });
  });

  it('زيارة ليست له: رسالة الخادم ورابط العودة', () => {
    const { create, http } = supervisionTest({ id: 30 });
    const { fixture, text } = create(VisitPage);
    http
      .expectOne('/api/SupervisionVisits/Get/30')
      .flush({ message: 'الزيارة ليست من زياراتك' }, { status: 403, statusText: 'Forbidden' });
    http.match(() => true);
    fixture.detectChanges();
    expect(text()).toContain('العودة إلى الزيارات');
  });
});
