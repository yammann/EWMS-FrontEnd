import { acceptanceFixture, finalAcceptanceFixture } from '../../testing/acceptance-fixture';
import { supervisionTest } from '../../testing/supervision-testing';
import { AcceptanceFormDialog } from './acceptance-form-dialog';

const contract = {
  id: 12,
  number: '15',
  title: 'الأعمال المدنية',
  status: 5,
  actualEndDate: '2026-12-01T00:00:00',
  terms: { warrantyMonths: 12 },
};
const ENUMS = {
  acceptanceResult: [
    { value: 1, name: 'مقبول' },
    { value: 2, name: 'مقبول بملاحظات' },
    { value: 3, name: 'مرفوض' },
  ],
  documentKind: [
    { value: 40, name: 'قرار لجنة الاستلام المؤقت' },
    { value: 45, name: 'محضر الاستلام المؤقت' },
    { value: 48, name: 'محضر الاستلام النهائي' },
  ],
};

describe('AcceptanceFormDialog', () => {
  function open(inputs: Record<string, unknown>) {
    const t = supervisionTest();
    const view = t.create(AcceptanceFormDialog, inputs);
    t.answer('SupervisionLookups/Enums', ENUMS);
    view.fixture.detectChanges();
    const pick = (label: string) => {
      [...view.el.querySelectorAll<HTMLElement>('.choice')]
        .find((x) => x.textContent?.trim() === label)!
        .querySelector('input')!
        .click();
      view.fixture.detectChanges();
    };
    return { ...t, ...view, pick };
  }

  it('الضمان يُقترح من يوم الكشف ومدة العقد، ولا يبدّل ما كتبه المستخدم', () => {
    const { c } = open({ presetKind: 45, contract });
    const { inspectionDate, warrantyStart, warrantyEnd } = c.form.controls;
    inspectionDate.setValue('2026-12-20');
    expect([warrantyStart.value, warrantyEnd.value]).toEqual(['2026-12-20', '2027-12-20']);
    inspectionDate.setValue('2026-12-22');
    expect(warrantyEnd.value).toBe('2027-12-22');
    warrantyEnd.setValue('2028-06-01');
    warrantyEnd.markAsDirty();
    inspectionDate.setValue('2026-12-24');
    expect([warrantyStart.value, warrantyEnd.value]).toEqual(['2026-12-24', '2028-06-01']);
  });

  it('عقد لا نعرف مدة ضمانه: تُترك نهايته للخادم', () => {
    const { c, text, pick, sent } = open({
      presetKind: 45,
      contract: { ...contract, terms: undefined },
    });
    c.form.patchValue({ documentDate: '2026-12-26', inspectionDate: '2026-12-20' });
    expect(text()).toContain('ما يُترك فارغاً يُحسب');
    pick('مقبول');
    c.save();
    expect(sent('POST', 'SupervisionAcceptances/Create').request.body).toMatchObject({
      kind: 45,
      contractId: 12,
      committeeDocumentId: null,
      result: 1,
      warrantyStart: '2026-12-20',
      warrantyEnd: null,
      claimNumber: null,
    });
  });

  it('القرار إلزامي، ومع القبول بملاحظات أو الرفض تلزم الملاحظات، والمرفوض بلا ضمان', () => {
    const { c, text, pick, sent, http, fixture } = open({ presetKind: 45, contract });
    c.form.patchValue({ documentDate: '2026-12-26', inspectionDate: '2026-12-20' });
    c.save();
    fixture.detectChanges();
    expect(text()).toContain('اختر قرار اللجنة');
    pick('مرفوض');
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('اكتب ملاحظات اللجنة');
    expect(text()).not.toContain('ينتهي في');
    c.form.patchValue({ committeeNotes: 'الأعمال ناقصة' });
    c.save();
    expect(sent('POST', 'SupervisionAcceptances/Create').request.body).toMatchObject({
      result: 3,
      committeeNotes: 'الأعمال ناقصة',
      warrantyStart: null,
      warrantyEnd: null,
    });
  });

  it('النهائي: كتاب المطالبة بدل الضمان وموقّعي الورق', () => {
    const { c, text, sent } = open({ record: finalAcceptanceFixture() });
    expect(text()).toContain('كتاب مطالبة المقاول');
    expect(text()).not.toContain('مندوب الجهة المالكة');
    c.save();
    expect(sent('PUT', 'SupervisionAcceptances/Update/48').request.body).toMatchObject({
      kind: 48,
      committeeDocumentId: 47,
      claimNumber: '77',
      warrantyStart: null,
      contractorSignerName: null,
      rowVersion: 'v1',
    });
  });

  it('ضمان محفوظ بغير مدة العقد لا يبدّله تغيير يوم الكشف', () => {
    const { c } = open({ record: acceptanceFixture({ warrantyEnd: '2028-01-01T00:00:00' }) });
    c.form.controls.inspectionDate.setValue('2026-12-21');
    expect(c.form.controls.warrantyStart.value).toBe('2026-12-21');
    expect(c.form.controls.warrantyEnd.value).toBe('2028-01-01');
  });

  it('من صفحة الاستلام يُختار النوع، والعقد بما يناسبه', () => {
    const { c, text, http, fixture } = open({});
    c.form.controls.kind.setValue(48);
    let hint: string | null | undefined;
    c.contracts.search('').subscribe(([first]) => (hint = first.hint));
    http
      .expectOne((r) => r.url.startsWith('/api/SupervisionContracts/GetAll'))
      .flush({ items: [{ ...contract, statusName: 'انتهت الأعمال', projectStatus: 1 }] });
    expect(hint).toContain('لا يقبل هذه الوثيقة');
    c.save();
    fixture.detectChanges();
    expect(text()).toContain('اختر عقداً استُلم مؤقتاً');
  });
});
