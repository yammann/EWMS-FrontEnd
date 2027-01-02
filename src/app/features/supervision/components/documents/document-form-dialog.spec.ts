import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { supervisionTest } from '../../testing/supervision-testing';
import { SupervisionContract, SupervisionDocument } from '../../data-access/supervision.models';
import { personForm } from '../../utils/people-form';
import { DocumentFormDialog } from './document-form-dialog';
import { PeopleFields } from './people-fields';

const CONTRACT = {
  id: 12,
  projectId: 4,
  projectName: 'مدرسة',
  branchId: 1,
  number: '15',
  title: 'الأعمال المدنية',
  status: 3,
  addableDocumentKinds: [1, 3, 12],
} as unknown as SupervisionContract;
const LISTS = {
  documentKind: [
    { value: 1, name: 'لجنة التنفيذ' },
    { value: 3, name: 'أمر المباشرة' },
    { value: 4, name: 'زيارة' },
    { value: 12, name: 'كتاب آخر' },
    { value: 40, name: 'قرار لجنة الاستلام المؤقت' },
    { value: 45, name: 'محضر استلام مؤقت' },
    { value: 60, name: 'قرار لجنة الفض الفنية' },
  ],
  documentSource: [
    { value: 1, name: 'من الإدارة' },
    { value: 2, name: 'وارد من الفرع التنفيذي' },
  ],
  committeeRole: [
    { value: 1, name: 'رئيس' },
    { value: 2, name: 'عضو' },
    { value: 3, name: 'منظم الجلسات' },
    { value: 4, name: 'عضو متمم' },
  ],
};

describe('DocumentFormDialog', () => {
  function open(inputs: object = { contract: CONTRACT }) {
    const t = supervisionTest();
    const view = t.create(DocumentFormDialog, { ...inputs });
    t.answer('SupervisionLookups/Enums', LISTS);
    t.answer('SupervisionLookups/Employees', []);
    view.fixture.detectChanges();
    const submit = () => view.el.querySelector('form')!.dispatchEvent(new Event('submit'));
    return { ...t, ...view, submit };
  }

  it('لا يعرض إلا الأنواع التي تُضاف من صفحة الوثائق', () => {
    expect(
      open()
        .c.kinds()
        .map((k) => k.value),
    ).toEqual([1, 3, 12]);
  });

  it('أمر المباشرة يلزمه عقد وتاريخ مباشرة', () => {
    const { c, http } = open({ project: { id: 4, name: 'مدرسة', branchId: 1 } });
    c.form.patchValue({ kind: 3, documentDate: '2026-12-20' });
    c.save();
    expect(c.shown('contractId')).toBe(true);
    expect(c.shown('effectiveDate')).toBe(true);
    http.expectNone((r) => r.method === 'POST');
  });

  it('يرسل أمر المباشرة على العقد المفتوحة صفحته', () => {
    const { c, sent } = open();
    c.form.patchValue({
      kind: 3,
      documentDate: '2026-12-20',
      effectiveDate: '2026-12-20',
      paperNumber: ' 44/م ',
    });
    c.form.controls.people.push(personForm({ userId: 51, title: 'ممثل الإشراف' }));
    c.form.controls.people.push(personForm({ name: ' ممثل المقاول ' }));
    c.save();
    expect(sent('POST', 'SupervisionDocuments/Create').request.body).toMatchObject({
      projectId: 4,
      contractId: 12,
      kind: 3,
      source: 1,
      paperNumber: '44/م',
      effectiveDate: '2026-12-20',
      siteHandoverDate: null,
      people: [
        { userId: 51, title: 'ممثل الإشراف' },
        { name: 'ممثل المقاول', title: null },
      ],
      members: null,
    });
  });

  it('اللجنة برئيس واحد، والأعضاء يُرسلون بأدوارهم', () => {
    const { c, http, sent, fixture, text, submit } = open();
    c.form.patchValue({ kind: 1, documentDate: '2026-12-20' });
    const members = c.form.controls.members;
    members.push(personForm({ name: 'عضو أول' }));
    members.at(0).patchValue({ name: 'الرئيس', role: 2 });
    submit();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('حدّد رئيساً واحداً للجنة');
    members.at(0).patchValue({ role: 1 });
    c.save();
    expect(sent('POST', 'SupervisionDocuments/Create').request.body.members).toEqual([
      { name: 'الرئيس', role: 1, jobTitle: null },
      { name: 'عضو أول', role: 2, jobTitle: null },
    ]);
  });

  it('دورا لجان الفض لا يُعرضان في غيرها', () => {
    const { c, fixture } = open();
    c.form.patchValue({ kind: 1 });
    fixture.detectChanges();
    const people: PeopleFields = fixture.debugElement.query(
      By.directive(PeopleFields),
    ).componentInstance;
    expect(people.roles().map((r) => r.value)).toEqual([1, 2]);
  });

  it('قرار لجنة الاستلام: لعقد انتهت أعماله، بأعضائه وحدهم وبلا مصدر', () => {
    const ended = { ...CONTRACT, status: 5, projectStatus: 1 };
    const { c, sent, el, text, http } = open({ contract: ended, presetKind: 40 });
    expect(el.querySelector('[formControlName=kind]')).toBeNull();
    expect(el.querySelector('[formControlName=source]')).toBeNull();
    expect(text()).toContain('قرار لجنة الاستلام المؤقت');
    expect(text()).not.toContain('الأسماء على الورقة');
    c.form.patchValue({ documentDate: '2026-12-20' });
    c.save();
    http.expectNone((r) => r.method === 'POST');
    c.form.controls.members.at(0).patchValue({ userId: 51 });
    c.save();
    expect(sent('POST', 'SupervisionDocuments/Create').request.body).toMatchObject({
      kind: 40,
      contractId: 12,
      source: 1,
      people: null,
      members: [{ userId: 51, role: 1, jobTitle: null }],
    });
  });

  describe('قرار لجنة الفض', () => {
    const alone = () => {
      const t = supervisionTest();
      const view = t.create(DocumentFormDialog, {});
      t.answer('SupervisionLookups/Enums', LISTS);
      view.fixture.detectChanges();
      return { ...t, ...view };
    };

    it('لكل عمليات الفرع: بلا مشروع ولا عقد ولا مصدر، ومدته من الإعدادات إن تُركت', () => {
      const { c, sent, answer, el, text, fixture } = alone();
      c.form.patchValue({ kind: 60, documentDate: '2026-12-20' });
      expect(answer('SupervisionLookups/Employees', [])).toBe(1);
      fixture.detectChanges();
      expect(el.querySelector('[formControlName=projectId]')).toBeNull();
      expect(el.querySelector('[formControlName=source]')).toBeNull();
      expect(text()).toContain('تعمل حتى');
      const members = c.form.controls.members;
      members.at(0).patchValue({ userId: 51 });
      members.at(1).patchValue({ userId: 52 });
      members.push(personForm({ userId: 53, role: 3 }));
      c.save();
      expect(sent('POST', 'SupervisionDocuments/Create').request.body).toMatchObject({
        projectId: undefined,
        branchId: null,
        kind: 60,
        source: 1,
        validUntil: null,
        people: null,
        members: [
          { userId: 51, role: 1 },
          { userId: 52, role: 2 },
          { userId: 53, role: 3 },
        ],
      });
    });

    it('رئيس بلا عضو يصوّت معه، أو منظمان، لا يُحفظ', () => {
      const { c, http } = alone();
      c.form.patchValue({ kind: 60, documentDate: '2026-12-20' });
      const members = c.form.controls.members;
      members.at(0).patchValue({ userId: 51 });
      members.at(1).patchValue({ userId: 52, role: 3 });
      expect(members.hasError('voter')).toBe(true);
      members.at(1).patchValue({ role: 2 });
      expect(members.valid).toBe(true);
      members.push(personForm({ userId: 53, role: 3 }));
      members.push(personForm({ userId: 54, role: 3 }));
      expect(members.hasError('organizers')).toBe(true);
      c.save();
      http.expectNone((r) => r.method === 'POST');
    });

    it('لا يُعرض في صفحة مشروع أو عقد', () => {
      expect(
        open()
          .c.kinds()
          .map((k) => k.value),
      ).not.toContain(60);
    });
  });

  it('قرار اللجنة لا يُعرض لعقد لا تناسبه حالته', () => {
    // الأنواع المتاحة لهذا العقد يحسبها الخادم من حالته
    const kinds = (addableDocumentKinds: number[]) => {
      const { c } = open({ contract: { ...CONTRACT, addableDocumentKinds } });
      const values = c.kinds().map((k) => k.value);
      TestBed.resetTestingModule();
      return values;
    };
    expect(kinds([3, 12])).not.toContain(40);
    expect(kinds([12, 40])).toContain(40);
  });

  it('ورق الأرشيف يلزمه ملخص غير فارغ', () => {
    const { c, http } = open();
    c.form.patchValue({ kind: 12, documentDate: '2026-12-20', summary: '   ' });
    c.save();
    expect(c.shown('summary')).toBe(true);
    http.expectNone((r) => r.method === 'POST');
  });

  it('سطر اسم فارغ يوقف الحفظ ويقول ما ينقصه', () => {
    const { c, http, fixture, text, submit } = open();
    c.form.patchValue({ kind: 12, documentDate: '2026-12-20', summary: 'كتاب' });
    c.form.controls.people.push(personForm());
    submit();
    fixture.detectChanges();
    expect(text()).toContain('اختر موظفاً أو اكتب الاسم');
    http.expectNone((r) => r.method === 'POST');
  });

  it('التعديل يملأ النموذج ولا يعرض النوع والعقد، ويعيد rowVersion', () => {
    const doc = {
      id: 9,
      projectId: 4,
      branchId: 1,
      contract: { id: 12 },
      kind: 1,
      source: 2,
      number: 'P01-26-0001',
      paperNumber: null,
      documentDate: '2026-12-20T00:00:00',
      effectiveDate: null,
      siteHandoverDate: null,
      summary: null,
      people: [{ userId: 51, name: 'موظف ترك الفرع', title: null }],
      members: [{ userId: null, name: 'الرئيس', role: 1, roleName: 'رئيس', jobTitle: 'مهندس' }],
      rowVersion: 'v2',
    } as unknown as SupervisionDocument;
    const { c, sent, el, text } = open({ doc });
    expect(el.querySelector('[formControlName=kind]')).toBeNull();
    expect(text()).toContain('موظف ترك الفرع');
    c.save();
    expect(sent('PUT', 'SupervisionDocuments/Update/9').request.body).toMatchObject({
      source: 2,
      documentDate: '2026-12-20',
      people: [{ userId: 51, title: null }],
      members: [{ name: 'الرئيس', role: 1, jobTitle: 'مهندس' }],
      rowVersion: 'v2',
    });
  });

  it('notifies the winner of a tender with a deadline, without asking for a project', () => {
    const { c, submit, sent, http, text } = open({
      presetKind: 64,
      tender: { id: 5, title: 'تمديدات', winnerName: 'شركة باء' },
    });
    expect(text()).toContain('شركة باء');
    expect(text()).not.toContain('المشروع');
    c.form.controls.documentDate.setValue('2026-12-20');
    submit();
    http.expectNone((r) => r.method === 'POST');
    c.form.controls.validUntil.setValue('2027-01-05');
    submit();
    expect(sent('POST', 'SupervisionDocuments/Create').request.body).toMatchObject({
      kind: 64,
      tenderId: 5,
      projectId: undefined,
      contractId: null,
      validUntil: '2027-01-05',
      members: null,
      people: null,
    });
  });
});
