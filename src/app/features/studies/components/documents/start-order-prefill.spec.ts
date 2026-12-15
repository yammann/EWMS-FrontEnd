import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { LookupsService } from '@core/services/lookups.service';
import { localDateInput } from '@core/utils/format';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import type { StudyStartOrder } from '../../data-access/studies.models';
import { StartOrderParent, StudyStartOrderFormDialog } from './start-order-form-dialog';

const RESPONSE_PARENT: StartOrderParent = {
  diwanTransactionId: 4,
  branchId: 7,
  proposedManagerUserId: 30,
  requiredDays: 30,
  resources: [{ id: 1, item: 'سيارة', quantity: 2, note: 'للكشف' }],
  staffEstimates: [
    { disciplineId: 11, disciplineName: 'معماري', staffCount: 2 },
    { disciplineId: 12, disciplineName: 'إنشائي', staffCount: 1 },
  ],
};

const BRANCH_DEPARTMENTS = [
  { id: 1, name: 'إدارة المشاريع', description: '', branchId: 7, branchName: 'ف', kind: 2 },
  { id: 2, name: 'التصميم المعماري', description: '', branchId: 7, branchName: 'ف', kind: null },
  { id: 3, name: 'التنسيق والارتباط', description: '', branchId: 7, branchName: 'ف', kind: 3 },
  {
    id: 4,
    name: 'إدارة المشاريع — فرع آخر',
    description: '',
    branchId: 8,
    branchName: 'غ',
    kind: 2,
  },
];

function create(parent: StartOrderParent, order: Partial<StudyStartOrder> | null = null) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: { hasPermission: () => false } },
      { provide: LookupsService, useValue: { departments: () => of(BRANCH_DEPARTMENTS) } },
      {
        provide: StudyLookupsService,
        useValue: {
          employees: () => of([{ id: 30, fullName: 'موظف', departmentId: 9, departmentName: 'x' }]),
          coordinationHeads: () => of([]),
          lookup: () => of([{ id: 11, name: 'معماري', isActive: true }]),
        },
      },
      { provide: StudyDocumentsService, useValue: { create: vi.fn(() => of({ id: 1 })) } },
    ],
  });
  const fixture = TestBed.createComponent(StudyStartOrderFormDialog);
  fixture.componentRef.setInput('parent', parent);
  if (order) fixture.componentRef.setInput('order', order);
  fixture.detectChanges();
  return fixture.componentInstance;
}

describe('start order prefilled from the response', () => {
  it('takes the deadline, resources and staff estimate from the response', () => {
    const dialog = create(RESPONSE_PARENT);
    const today = new Date();
    const deadline = localDateInput(
      new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30),
    );
    expect(dialog.form.controls.studyDeadline.value).toBe(deadline);
    expect(dialog.form.controls.resources.getRawValue()).toEqual([
      { item: 'سيارة', quantity: 2, note: 'للكشف' },
    ]);
    expect(dialog.form.controls.staff.getRawValue()).toEqual([
      { disciplineId: 11, staffCount: 2 },
      { disciplineId: 12, staffCount: 1 },
    ]);
    // اختصاص موقوف من التقدير يبقى ظاهراً في سطره
    expect(dialog.disciplines().map((d) => d.id)).toEqual([11, 12]);
  });

  it('moves the deadline with the start date until it is edited by hand', () => {
    const dialog = create(RESPONSE_PARENT);
    const { studyStartDate, studyDeadline } = dialog.form.controls;
    studyStartDate.setValue('2027-01-31');
    expect(studyDeadline.value).toBe('2027-03-02');
    studyDeadline.setValue('2027-04-01');
    studyDeadline.markAsDirty();
    studyStartDate.setValue('2027-02-01');
    expect(studyDeadline.value).toBe('2027-04-01');
  });

  it('copies the staff for the regional track too, and saves counts only', () => {
    const dialog = create({ ...RESPONSE_PARENT, track: 2, followingDepartmentId: 5 });
    expect(dialog.form.controls.staff.length).toBe(2);
    expect(dialog.form.controls.resources.length).toBe(1);
  });

  it('sends discipline counts without engineer names', () => {
    const dialog = create(RESPONSE_PARENT);
    dialog.form.controls.competentDepartmentId.setValue(9);
    dialog.save();
    const service = TestBed.inject(StudyDocumentsService) as unknown as {
      create: ReturnType<typeof vi.fn>;
    };
    const body = service.create.mock.calls[0][1];
    expect(body.staff).toEqual([
      { disciplineId: 11, staffCount: 2 },
      { disciplineId: 12, staffCount: 1 },
    ]);
    expect(body).not.toHaveProperty('engineers');
  });

  it('rejects the same discipline twice', () => {
    const dialog = create(RESPONSE_PARENT);
    dialog.addStaff(11, 1);
    expect(dialog.duplicateStaff()).toBe(true);
  });
});

describe('start order competent department kind (2026-12-15)', () => {
  it('central study: only «central administrative» departments of the branch', () => {
    const dialog = create(RESPONSE_PARENT);
    expect(dialog.departments().map((d) => d.id)).toEqual([1]);
  });

  it('regional branch: keeps the following department of the assignment', () => {
    const dialog = create({ ...RESPONSE_PARENT, track: 2, followingDepartmentId: 3 });
    expect(dialog.departments().map((d) => d.id)).toEqual([1, 2, 3]);
    expect(dialog.form.controls.competentDepartmentId.value).toBe(3);
  });

  it('a central draft with a department of another kind asks for a new one', () => {
    const dialog = create(RESPONSE_PARENT, {
      id: 9,
      competentDepartmentId: 2,
      competentDepartmentName: 'التصميم المعماري',
      projectManagerUserId: 30,
      orderDate: '2026-12-01',
      studyStartDate: '2026-12-02',
      studyDeadline: '2027-01-02',
      staff: [],
      resources: [],
    });
    expect(dialog.form.controls.competentDepartmentId.value).toBe(0);
    expect(dialog.staleCompetent()).toBe('التصميم المعماري');
  });
});
