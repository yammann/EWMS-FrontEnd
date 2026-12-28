import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { qualityFixture } from '../../testing/quality-fixture';
import { paged, supervisionTest } from '../../testing/supervision-testing';
import { visitFixture } from '../../testing/visit-fixture';
import { QualityReportFormPage } from './quality-report-form-page';

const ENUMS = {
  checkedReferences: [
    { value: 1, name: 'العقد وملحقاته' },
    { value: 4, name: 'جدول الكميات' },
  ],
  qualityCheckResult: [
    { value: 1, name: 'مطابق' },
    { value: 4, name: 'عدم مطابقة جسيمة' },
  ],
};

describe('QualityReportFormPage', () => {
  function start(id: number, query: Record<string, string> = {}, permissions?: string[]) {
    const t = supervisionTest({ id, query, permissions });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const view = t.create(QualityReportFormPage);
    t.answer('SupervisionLookups/Enums', ENUMS);
    return { ...t, ...view, navigate };
  }
  function edit(report = qualityFixture()) {
    const view = start(30);
    view.answer('SupervisionQualityReports/Get/30', report);
    view.answer('SupervisionLookups/Employees', []);
    view.answer('SupervisionContracts/Get/12', { items: [] });
    view.fixture.detectChanges();
    return view;
  }

  it('تقرير جديد من العقد: بنوده وملاحظاته المفتوحة، ويُحفظ مسودة ثم تُفتح صفحته', () => {
    const { c, answer, fixture, text, sent, navigate } = start(0, { contract: '12' });
    answer('SupervisionContracts/Get/12', {
      id: 12,
      number: '15',
      title: 'الأعمال المدنية',
      branchId: 1,
      items: [{ id: 501, code: 'A1', description: 'خرسانة' }],
    });
    answer('SupervisionFindings/GetAll', paged(visitFixture().pendingFindings));
    answer('SupervisionLookups/Employees', []);
    fixture.detectChanges();
    expect(text()).toContain('15 — الأعمال المدنية');
    expect(text()).toContain('عزل ناقص');

    c.form.patchValue({ visitedAt: '2026-12-26T10:00', documentDate: '2026-12-27' });
    c.form.controls.members.at(0).patchValue({ userId: 54 });
    c.toggleReference(4);
    c.addCheck();
    const check = c.form.controls.checks.at(0);
    check.patchValue({ subject: 'عزل السطح', result: 4 });
    fixture.detectChanges();
    expect(text()).toContain('العنصر أو العمل وموقعه');
    expect(text()).toContain('افتح ملاحظة لهذا الفحص');
    c.openFinding(check);
    c.save();
    const request = sent('POST', 'SupervisionQualityReports/Create');
    expect(request.request.body).toMatchObject({
      contractId: 12,
      visitedAt: '2026-12-26T10:00',
      checkedReferences: [4],
      members: [{ userId: 54, role: 1 }],
      checks: [{ subject: 'عزل السطح', result: 4, findingIndex: 0 }],
      findings: [{ id: null, description: 'عزل السطح' }],
      followUps: [],
      rowVersion: null,
    });
    request.flush(qualityFixture());
    expect(navigate).toHaveBeenCalledWith(['/supervision/quality-reports', 30]);
  });

  it('حقل ناقص: يُشار إليه ولا يُرسل شيء', () => {
    const { c, http, fixture, text } = start(0);
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('اختر العقد الذي كشفت عليه اللجنة');
    expect(text()).toContain('أدخل تاريخ زيارة اللجنة ووقتها');
  });

  it('تغيير العقد يفك ما رُبط ببنود العقد السابق وملاحظاته', () => {
    const { c } = start(0);
    c.form.controls.contractId.setValue(12);
    c.addCheck();
    const { contractItemId, link } = c.form.controls.checks.at(0).controls;
    contractItemId.setValue(501);
    link.setValue(89);
    c.form.controls.contractId.setValue(13);
    expect([contractItemId.value, link.value]).toEqual([null, null]);
  });

  it('التعديل يعيد المحفوظ كما هو بلجنته ومراجعه', () => {
    const { c, sent } = edit();
    c.save();
    expect(sent('PUT', 'SupervisionQualityReports/Update/30').request.body).toMatchObject({
      contractId: 12,
      documentDate: '2026-12-26',
      checkedReferences: [1, 4],
      recommendations: 'معالجة التشقق',
      members: [
        { userId: 54, role: 1, jobTitle: 'مهندسة' },
        { name: 'عضو من المالك', role: 2 },
      ],
      findings: [{ id: 90 }],
      checks: [{ result: 3, findingIndex: 0 }],
      followUps: [{ findingId: 88, result: 2 }],
      rowVersion: 'v1',
    });
  });

  it('المرفوض يُنبَّه أن تعديله يمحو تواقيعه، والمؤرشف لا يُفتح للتعديل', () => {
    expect(edit(qualityFixture({}, { status: 4 })).text()).toContain('يمحو تواقيعه');
    TestBed.resetTestingModule();
    const archived = edit(qualityFixture({}, { canEdit: false, statusName: 'مؤرشفة' }));
    expect(archived.navigate).toHaveBeenCalledWith(['/supervision/quality-reports', 30]);
  });
});
