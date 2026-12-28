import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { supervisionTest } from '../../testing/supervision-testing';
import { visitFixture } from '../../testing/visit-fixture';
import { VisitResultsPage } from './visit-results-page';

describe('VisitResultsPage', () => {
  function open(visit = visitFixture(), permissions?: string[]) {
    const t = supervisionTest({ id: 30, permissions });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(VisitResultsPage);
    t.answer('SupervisionVisits/Get/30', visit);
    t.answer('SupervisionLookups/Employees', []);
    t.answer('SupervisionContracts/Get/12', {
      items: [{ id: 501, code: 'A1', description: 'خرسانة' }],
    });
    view.fixture.detectChanges();
    const body = () => t.sent('PUT', 'SupervisionVisits/Results/30').request.body;
    return { ...t, ...view, navigate, body };
  }

  it('يعيد حفظ المحفوظ كما هو: الملاحظة برقمها، والفحص مربوط بترتيبها، والمتابعة وحدها دون ما لم يُتابَع', () => {
    const { c, body } = open();
    c.save();
    expect(body()).toMatchObject({
      visitedAt: '2026-12-26T10:00',
      contractorRepresentative: 'ممثل المقاول',
      workProgressPercent: 35,
      findings: [{ id: 90, description: 'تشقق في جدار القبو', dueDate: '2026-12-30' }],
      checks: [{ subject: 'خرسانة الأساسات', result: 3, findingIndex: 0, findingId: null }],
      followUps: [
        {
          findingId: 88,
          result: 2,
          treatment: 'أُضيف الحديد',
          evidence: null,
          dueDate: '2027-01-10',
        },
      ],
      rowVersion: 'v1',
    });
  });

  it('فحص غير مطابق يفتح ملاحظة بنصه مربوطة به، وحذفها يفك الربط', () => {
    const { c, body } = open();
    c.addCheck();
    const check = c.form.controls.checks.at(1);
    check.patchValue({ subject: 'عزل السطح', result: 3 });
    c.openFinding(check);
    c.removeFinding(0);
    expect(c.form.controls.checks.at(0).value.link).toBeNull();
    c.save();
    const sent = body();
    expect(sent.findings).toEqual([
      expect.objectContaining({ id: null, description: 'عزل السطح' }),
    ]);
    expect(sent.checks.map((x: { findingIndex: number }) => x.findingIndex)).toEqual([null, 0]);
  });

  it('الفحص يُربط بملاحظة سابقة برقمها لا بترتيبها', () => {
    const { c, body } = open();
    c.form.controls.checks.at(0).controls.link.setValue(89);
    c.save();
    expect(body().checks[0]).toMatchObject({ findingIndex: null, findingId: 89 });
  });

  it('لا تُغلق ملاحظة سابقة بلا دليل، والرسالة تذكر مرجعها', () => {
    const { c, http, fixture, text, body } = open();
    const pending = c.form.controls.followUps.at(1);
    expect(pending.controls.finding.value.refNumber).toBe(2);
    pending.patchValue({ result: 1 });
    c.save();
    http.expectNone((r) => r.method === 'PUT');
    fixture.detectChanges();
    expect(text()).toContain('أكمل متابعة الملاحظة 2 قبل الحفظ');
    pending.patchValue({ evidence: 'صورة وقياس' });
    c.save();
    expect(body().followUps[1]).toMatchObject({ findingId: 89, result: 1, evidence: 'صورة وقياس' });
  });

  it('المواعيد لا تكون قبل يوم الزيارة، ويُعاد الفحص إن تغيّر يومها', () => {
    const { c, http } = open();
    c.form.patchValue({ nextVisitDate: '2026-12-25' });
    expect(c.form.controls.nextVisitDate.hasError('beforeVisit')).toBe(true);
    c.form.patchValue({ visitedAt: '2026-12-24T10:00' });
    expect(c.form.controls.nextVisitDate.valid).toBe(true);
    c.form.patchValue({ visitedAt: '2026-12-31T10:00' });
    expect(c.form.controls.findings.at(0).controls.dueDate.valid).toBe(false);
    c.save();
    http.expectNone((r) => r.method === 'PUT');
  });

  it('حقل بند العقد يختفي عمن لا يعرض العقود', () => {
    expect(open().el.querySelector('[formControlName=contractItemId]')).not.toBeNull();
  });

  it('المهندس الذي يُدخل نتائج زياراته وحدها يحفظ بلا بند العقد', () => {
    const { el } = open(visitFixture(), ['EnterSupervisionVisitResults']);
    expect(el.querySelector('[formControlName=contractItemId]')).toBeNull();
  });

  it('زيارة لا تُدخل نتائجها تعود إلى صفحتها', () => {
    const { navigate } = open(visitFixture({ canEnterResults: false, stateName: 'مؤرشفة' }));
    expect(navigate).toHaveBeenCalledWith(['/supervision/visits', 30]);
  });
});
