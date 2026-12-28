import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SupervisionContract } from '../../data-access/supervision.models';
import { progressFixture } from '../../testing/progress-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { AcceptanceSteps } from './acceptance-steps';

const CONTRACT = {
  id: 12,
  projectId: 4,
  branchId: 1,
  number: '15',
  title: 'الأعمال المدنية',
  status: 5,
  projectStatus: 1,
} as SupervisionContract;

describe('AcceptanceSteps', () => {
  function open(progress = progressFixture(), contract: SupervisionContract | null = CONTRACT) {
    const t = supervisionTest();
    const view = t.create(AcceptanceSteps, { contractId: 12, contract });
    t.answer('SupervisionAcceptances/Progress/12', progress);
    view.fixture.detectChanges();
    const step = (name: string) =>
      [...view.el.querySelectorAll('.steps > li')].find((li) => li.textContent?.includes(name))!;
    return { ...t, ...view, step };
  }

  it('كل خطوة بحالها: مؤرشفة برابطها، وجارية بتواقيعها، ومرفوضة، ومنتظرة بسببها', () => {
    const { step, text } = open(
      progressFixture({
        8: { done: true, documentsCount: 1, documentId: 9, status: 3, statusName: 'مؤرشفة' },
        41: {
          documentsCount: 1,
          status: 2,
          statusName: 'بانتظار التواقيع',
          signaturesCount: 4,
          signedCount: 2,
        },
        44: { documentsCount: 1, documentId: 11, status: 4, statusName: 'مرفوضة' },
        47: { canCreate: false, blockedReason: 'لم يُستلم العقد مؤقتاً' },
      }),
    );
    expect(text()).toContain('أُنجز 1 من 12');
    expect(step('كتاب انتهاء الأعمال').className).toBe('done');
    expect(step('كتاب انتهاء الأعمال').querySelector('a')!.getAttribute('href')).toBe(
      '/supervision/documents/9',
    );
    const quality = step('تقرير لجنة الجودة');
    expect(quality.className).toBe('current');
    expect(quality.textContent).toContain('التواقيع 2 من 4');
    // لا يعرض هذا النوع: يرى حاله بلا رابط
    expect(quality.querySelector('.name a')).toBeNull();
    expect(step('مطابقة المواد').className).toBe('stopped');
    expect(step('قرار لجنة الاستلام النهائي').textContent).toContain('لم يُستلم العقد مؤقتاً');
  });

  it('يقول ما لا يقوله الخادم: محضر بلا قرار لجنته، وغرامة على عقد لم يتأخر', () => {
    const onTime = { plannedEndDate: '2026-12-10T00:00:00' };
    const { step } = open(progressFixture({}, onTime));
    expect(step('محضر الاستلام المؤقت').textContent).toContain('يسبقه قرار لجنة الاستلام المؤقت');
    expect(step('غرامة التأخير').textContent).toContain('لم يتأخر العقد');
    TestBed.resetTestingModule();
    const ready = open(progressFixture({ 40: { documentsCount: 1, status: 1 } }));
    expect(ready.step('محضر الاستلام المؤقت').textContent).not.toContain('يسبقه');
    expect(ready.step('غرامة التأخير').textContent).not.toContain('لم يتأخر');
  });

  it('إضافة قرار اللجنة تفتح نموذجه لهذا العقد، ثم صفحة الوثيقة', () => {
    const { step, fixture, el, c, answer } = open();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    step('قرار لجنة الاستلام المؤقت').querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    answer('SupervisionLookups/Employees', []);
    expect(el.querySelector('app-document-form-dialog')).not.toBeNull();
    c.added({ id: 40, kind: 40 } as never);
    expect(navigate).toHaveBeenCalledWith(['/supervision/documents', 40]);
  });

  it('الحصر الفعلي ومطابقة المواد يُضافان في نافذة ولو كان لا يرى العقود', () => {
    const { step, fixture, el } = open(progressFixture(), null);
    step('الحصر الفعلي').querySelector<HTMLButtonElement>('button')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-quantity-form-dialog')!.textContent).toContain('حصر فعلي جديد');
    fixture.componentInstance.adding.set(44);
    fixture.detectChanges();
    expect(el.querySelector('app-material-form-dialog')!.textContent).toContain(
      'مطابقة مواد الاستلام',
    );
  });

  it('ما نموذجه صفحة كاملة يُضاف برابطها لهذا العقد', () => {
    const { step } = open();
    expect(step('تقرير لجنة الجودة').querySelector('a')!.getAttribute('href')).toBe(
      '/supervision/quality-reports/new?contract=12',
    );
  });

  it('الملاحظات المفتوحة تُذكر برابطها، ومن لا يرى العقد يُقال له أين تُضاف قراراته', () => {
    const { text, el, step } = open(progressFixture({}, {}, 3), null);
    expect(text()).toContain('ملاحظات مفتوحة: 3');
    expect(el.querySelector('.alert-warning a')!.getAttribute('href')).toBe(
      '/supervision/contracts/12?tab=findings',
    );
    expect(step('قرار لجنة الاستلام المؤقت').textContent).toContain('تُضاف من صفحة العقد');
  });
});
