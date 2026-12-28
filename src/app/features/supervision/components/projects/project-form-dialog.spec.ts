import { supervisionTest } from '../../testing/supervision-testing';
import { SupervisionProjectFormDialog } from './project-form-dialog';

const STUDY = {
  studyProjectId: 31,
  code: 'DAM-7',
  name: 'مدرسة',
  version: 1,
  studyBranchName: 'دمشق',
  ownerName: 'وزارة التربية',
  governorateCode: 'DM',
  governorateName: 'دمشق',
  area: null,
  siteId: null,
  siteName: null,
  workType: 2,
  workTypeName: 'صيانة وترميم',
};

describe('SupervisionProjectFormDialog', () => {
  function open(inputs: Record<string, unknown> = {}, permissions?: string[]) {
    const t = supervisionTest({ permissions });
    const view = t.create(SupervisionProjectFormDialog, inputs);
    t.answer('SupervisionExecutingBranches/GetAll', [
      { id: 5, branchId: 1, name: 'فرع الريف', isActive: true },
      { id: 6, branchId: 1, name: 'فرع قديم', isActive: false },
    ]);
    t.answer('SupervisionLookups/Employees', [
      { id: 8, fullName: 'سامر', departmentName: 'الإشراف' },
    ]);
    view.fixture.detectChanges();
    const order = {
      executingBranchId: 5,
      executionOrderNumber: ' 44/ت ',
      executionOrderDate: '2026-12-20',
    };
    return { ...t, ...view, order };
  }

  it('opens from a study with the order only: identity stays with the study', () => {
    const { c, sent, order, el, text } = open({ study: STUDY });
    expect(text()).toContain('تُنسخ هذه البيانات من الدراسة');
    expect(el.querySelector('[formControlName=code]')).toBeNull();
    c.form.patchValue(order);
    c.save();
    const body = sent('POST', 'SupervisionProjects/Create').request.body;
    expect(body).toMatchObject({
      studyProjectId: 31,
      executingBranchId: 5,
      executionOrderNumber: '44/ت',
      workType: 2,
      siteId: null,
      followerUserId: null,
    });
    expect('code' in body).toBe(false);
  });

  it('offers active executing branches only for a new project', () => {
    expect(
      open({ study: STUDY })
        .c.executing()
        .map((b) => b.id),
    ).toEqual([5]);
  });

  it('refuses to open without a listed executing branch, and says where branches are added', () => {
    const { c, http, order, fixture, text } = open({ study: STUDY });
    c.form.patchValue({ ...order, executingBranchId: 0 });
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('اختر الفرع التنفيذي');
    expect(text()).toContain('تُضاف الأفرع التنفيذية من إعدادات الإشراف');
  });

  it('needs the whole identity without a study, and the typed owner name', () => {
    const { c, http, sent, order, fixture, text } = open();
    c.form.patchValue(order);
    c.save();
    fixture.detectChanges();
    http.expectNone((r) => r.method === 'POST');
    expect(text()).toContain('اكتب كود المشروع');
    expect(text()).toContain('اختر الجهة المالكة');

    c.form.patchValue({ code: 'S-1', name: 'جسر', governorateCode: 'DM', workType: 1 });
    c.form.controls.ownerBeneficiaryId.setValue(c.typed);
    c.save();
    http.expectNone((r) => r.method === 'POST');
    c.form.patchValue({ ownerName: 'بلدية الميدان' });
    c.save();
    expect(sent('POST', 'SupervisionProjects/Create').request.body).toMatchObject({
      code: 'S-1',
      ownerBeneficiaryId: null,
      ownerName: 'بلدية الميدان',
      subBeneficiaryId: null,
      subOwnerName: null,
    });
  });

  it('clears the sub-owner when the owner changes', () => {
    const { c, answer } = open();
    c.form.controls.ownerBeneficiaryId.setValue(3);
    answer('StudyLookups', []);
    c.form.controls.subBeneficiaryId.setValue(12);
    c.form.controls.ownerBeneficiaryId.setValue(4);
    expect(c.form.controls.subBeneficiaryId.value).toBe(0);
  });

  it('keeps the saved site when the editor may not list sites', () => {
    const project = {
      ...STUDY,
      id: 2,
      branchId: 1,
      studyProjectId: null,
      ownerBeneficiaryId: null,
      subBeneficiaryId: null,
      subOwnerName: 'مديرية',
      siteId: 77,
      executingBranchId: 6,
      executingBranchName: 'فرع قديم',
      followerUserId: null,
      executionOrderNumber: '9',
      executionOrderDate: '2026-12-10T00:00:00',
      ownerContractDate: null,
      rowVersion: 'v3',
    };
    const { c, sent } = open({ project }, ['ViewSupervisionProjects']);
    expect(c.executing().map((b) => b.id)).toEqual([5, 6]);
    c.save();
    expect(sent('PUT', 'SupervisionProjects/Update/2').request.body).toMatchObject({
      siteId: 77,
      rowVersion: 'v3',
      ownerName: 'وزارة التربية',
      subOwnerName: 'مديرية',
      executionOrderDate: '2026-12-10',
    });
  });

  it('asks the organization-wide user for the branch before its lists', () => {
    const t = supervisionTest({ permissions: ['ViewOrganizationDashboard'] });
    const { c } = t.create(SupervisionProjectFormDialog, { study: STUDY });
    t.http.expectNone((r) => r.url.includes('SupervisionLookups/Employees'));
    expect(c.form.controls.branchId.invalid).toBe(true);
    c.form.controls.branchId.setValue(3);
    t.http.expectOne('/api/SupervisionLookups/Employees?branchId=3');
  });
});
