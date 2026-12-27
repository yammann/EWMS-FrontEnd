import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { ConfirmService } from '@shared/ui/confirm.service';
import { StudyAccess } from '../../data-access/study-access';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StudyApproval, StudyProject, StudyProjectArchive } from '../../data-access/studies.models';
import { FilePrinter } from '../../utils/print-file';
import { StudyProjectHandoverPage } from './study-project-handover-page';

const row = (over: Partial<StudyApproval>): StudyApproval => ({
  id: 1,
  signerRole: 8,
  signerRoleName: 'إدارة المشاريع',
  sortOrder: 1,
  decision: 1,
  decisionName: 'بانتظار',
  signerUserId: null,
  signerName: null,
  jobTitle: null,
  hasSignature: false,
  decidedAt: null,
  note: null,
  canDecide: false,
  ...over,
});

const signing: StudyProject = {
  id: 7,
  code: 'ST-007',
  name: 'مدرسة',
  startOrderId: 1,
  startOrderNumber: 'PIO-1',
  branchId: 1,
  branchName: 'الدراسات',
  managerUserId: 2,
  managerName: 'منسق المشروع',
  plannedStartDate: '2026-01-01',
  plannedEndDate: '2026-12-01',
  actualStartDate: '2026-01-05',
  actualEndDate: null,
  status: 1,
  statusName: 'جارٍ',
  progress: 100,
  createdByName: '',
  createdAt: '2026-01-01',
  updatedAt: null,
  rowVersion: '',
  qualityPhase: 5,
  qualityPhaseName: 'طُبعت المخططات وأُرشفت',
  qualityReferredAt: '2026-11-20T08:00:00',
  qualityReturnedAt: null,
  qualityReturnReason: null,
  qualityApprovedAt: '2026-11-25T08:00:00',
  qualityApprovedByName: 'رئيس الجودة',
  scheduleSubmittedAt: '2026-11-28T08:00:00',
  scheduleSubmittedByName: 'مخطط المشاريع',
  scheduleApprovedAt: '2026-12-01T08:00:00',
  scheduleApprovedByName: 'رئيس الفرع',
  archivedAt: '2026-12-05T08:00:00',
  archivedByName: 'مكتب الطباعة',
  canConfirmHandover: true,
  canViewSchedule: true,
  canUploadSchedule: false,
  canSubmitSchedule: false,
  scheduleFiles: [],
  canEdit: false,
  canDelete: false,
  canCancel: false,
  canReactivate: false,
  canViewFull: true,
  viewLevel: 1,
  viewLevelName: '',
  canReferToQuality: false,
  canApproveQuality: false,
  canReturnFromQuality: false,
  canAddStage: false,
  canEditStages: false,
  canDeleteStages: false,
  canCloseStages: false,
  chain: null,
  departments: [
    {
      id: 1,
      departmentId: 3,
      departmentName: 'التصميم',
      addedByName: '',
      addedAt: '',
      offices: [],
      canManageMembers: false,
      members: [
        {
          userId: 9,
          fullName: 'مهندسة معمارية',
          roleTitle: 'رئيسة الفريق',
          assignedByName: '',
          assignedAt: '',
        },
      ],
    },
  ],
  stages: [
    {
      id: 1,
      projectId: 7,
      name: 'الطلب',
      linkedDocument: 1,
      linkedDocumentName: 'الطلب',
      isQualityControl: false,
      sortOrder: 1,
      weight: 0,
      plannedStartDate: null,
      plannedEndDate: null,
      actualStartDate: null,
      actualEndDate: null,
      status: 3,
      statusName: 'مغلقة',
      progress: 100,
      responsibleDepartmentId: null,
      responsibleDepartmentName: null,
      closedByName: null,
      closedAt: null,
      tasksTotal: 0,
      tasksDone: 0,
      rowVersion: '',
      canAddTask: false,
    },
    {
      id: 2,
      projectId: 7,
      name: 'التصميم المعماري',
      linkedDocument: 0,
      linkedDocumentName: '',
      isQualityControl: false,
      sortOrder: 2,
      weight: 50,
      plannedStartDate: null,
      plannedEndDate: null,
      actualStartDate: null,
      actualEndDate: null,
      status: 3,
      statusName: 'مغلقة',
      progress: 100,
      responsibleDepartmentId: 3,
      responsibleDepartmentName: 'التصميم',
      closedByName: 'رئيس التصميم',
      closedAt: '2026-11-15T08:00:00',
      tasksTotal: 4,
      tasksDone: 4,
      rowVersion: '',
      canAddTask: false,
    },
    {
      id: 3,
      projectId: 7,
      name: 'تدقيق الجودة',
      linkedDocument: 0,
      linkedDocumentName: '',
      isQualityControl: true,
      sortOrder: 3,
      weight: 0,
      plannedStartDate: null,
      plannedEndDate: null,
      actualStartDate: null,
      actualEndDate: null,
      status: 3,
      statusName: 'مغلقة',
      progress: 100,
      responsibleDepartmentId: 5,
      responsibleDepartmentName: 'ضبط الجودة',
      closedByName: 'رئيس الجودة',
      closedAt: '2026-11-24T08:00:00',
      tasksTotal: 1,
      tasksDone: 1,
      rowVersion: '',
      canAddTask: false,
    },
  ],
  approvals: [],
};
/** سطور تسليم قديمة (قبل 2026-12-10) */
const legacyRows = [
  row({
    id: 1,
    decision: 2,
    decisionName: 'معتمد',
    signerName: 'رئيس إدارة المشاريع',
    decidedAt: '2026-12-05T10:00:00',
  }),
  row({ id: 2, signerRole: 4, signerRoleName: 'رئيس الفرع', sortOrder: 2, canDecide: true }),
];
const archive = {
  projectId: 7,
  code: 'ST-007',
  drawings: [
    {
      id: 3,
      kind: 1,
      kindName: 'معماري',
      name: 'المسقط الأفقي',
      drawingNumber: 'AR-01',
      drawingDate: '2026-11-01',
      departmentName: 'التصميم',
      status: 3,
      statusName: 'معتمد',
      versionId: 9,
      versionLabel: 'Draft-2',
      versionStatus: 3,
      versionStatusName: 'معتمد',
      files: [
        {
          id: 1,
          ownerType: 8,
          ownerId: 3,
          attachmentTypeId: 1,
          attachmentTypeName: 'لوحة',
          fileName: 'AR-01.pdf',
          contentType: 'application/pdf',
          size: 10,
          previewable: true,
          uploadedByName: '',
          uploadedAt: '',
          canDelete: false,
        },
      ],
    },
  ],
} as unknown as StudyProjectArchive;

async function openHandover(
  project: StudyProject = signing,
  access: Record<string, boolean> = { viewArchive: true },
  archiveCall = of(archive),
) {
  const confirmed: StudyProject = {
    ...project,
    status: 3,
    statusName: 'مكتمل',
    canConfirmHandover: false,
    handedOverAt: '2026-12-10T09:30:00',
    handedOverByName: 'موظف الديوان',
  };
  // بعد التأكيد يعيد الخادم المشروع مكتملاً في كل قراءة تالية
  let current = project;
  const service = {
    get: vi.fn(() => of(current)),
    archive: vi.fn(() => archiveCall),
    confirmHandover: vi.fn(() => {
      current = confirmed;
      return of(confirmed);
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'studies/projects/:id/handover', component: StudyProjectHandoverPage },
      ]),
      { provide: StudyProjectsService, useValue: service },
      { provide: StudyAccess, useValue: { can: () => access } },
      { provide: StudyDocumentsService, useValue: { responseNumberOf: () => of(null) } },
      {
        provide: StudyAttachmentsService,
        useValue: { previewBlob: () => of(new Blob()), download: vi.fn() },
      },
      { provide: FilePrinter, useValue: { print: vi.fn(), release: vi.fn() } },
      { provide: AuthService, useValue: { hasPermission: () => false } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl(
    '/studies/projects/7/handover',
    StudyProjectHandoverPage,
  );
  const text = () => harness.routeNativeElement!.textContent!;
  const tabs = () =>
    [...harness.routeNativeElement!.querySelectorAll('[role="tab"]')].map((t) =>
      t.textContent!.trim(),
    );
  return { harness, page, service, text, tabs, confirm: TestBed.inject(ConfirmService) };
}

const buttonsOf = (harness: RouterTestingHarness, label: string) =>
  [...harness.routeNativeElement!.querySelectorAll('button')].filter(
    (b) => b.textContent!.trim() === label,
  );

describe('StudyProjectHandoverPage', () => {
  it('waits for one confirmation from the diwan or coordination, with no signing panel (2026-12-10)', async () => {
    const { text, harness } = await openHandover();
    expect(text()).toContain('المشروع بانتظار تأكيد التسليم من الديوان أو التنسيق والارتباط');
    expect(text()).not.toContain('تواقيع التسليم');
    expect(buttonsOf(harness, 'توقيع')).toHaveLength(0);
    expect(buttonsOf(harness, 'تأكيد التسليم')).toHaveLength(1);
  });

  it('confirms the handover after a confirmation dialog and shows who confirmed it', async () => {
    const { page, service, confirm, harness, text } = await openHandover();
    const done = page.confirmHandover(signing);
    expect(confirm.current()?.message).toContain('ST-007');
    confirm.answer(true);
    await done;
    harness.detectChanges();
    expect(service.confirmHandover).toHaveBeenCalledWith(7);
    expect(text()).toContain('أكّد التسليم: موظف الديوان');
    expect(buttonsOf(harness, 'تأكيد التسليم')).toHaveLength(0);
  });

  it('hides the confirm button without the permission flag', async () => {
    const { harness } = await openHandover({ ...signing, canConfirmHandover: false });
    expect(buttonsOf(harness, 'تأكيد التسليم')).toHaveLength(0);
  });

  it('shows the signatures of a legacy signed handover read-only', async () => {
    const { text, harness } = await openHandover({ ...signing, approvals: legacyRows });
    expect(text()).toContain('تواقيع التسليم (سابقة)');
    expect(text()).toContain('رئيس إدارة المشاريع');
    expect(buttonsOf(harness, 'توقيع')).toHaveLength(0);
  });

  it('summarises the closing steps and the work and quality stages, not the document stages', async () => {
    const { text } = await openHandover();
    expect(text()).toContain('رئيس الجودة');
    expect(text()).toContain('مخطط المشاريع');
    expect(text()).toContain('مكتب الطباعة');
    expect(text()).toContain('1 مغلقة من 1');
    expect(text()).toContain('التصميم المعماري');
    expect(text()).toContain('تدقيق الجودة');
    expect(text()).toContain('1 مراحل مستندات');
  });

  it('says the project was delivered and by whom', async () => {
    const delivered: StudyProject = {
      ...signing,
      status: 3,
      statusName: 'مكتمل',
      actualEndDate: '2026-12-10',
      approvals: [
        legacyRows[0],
        row({
          id: 2,
          signerRole: 4,
          signerRoleName: 'رئيس الفرع',
          sortOrder: 2,
          decision: 2,
          signerName: 'رئيس الفرع الأول',
        }),
      ],
    };
    const { text } = await openHandover(delivered);
    expect(text()).toContain('سُلِّم المشروع');
    expect(text()).toContain('2026/12/10');
    expect(text()).toContain('رئيس الفرع الأول');
  });

  it('is the handover record of the first version once the project is reopened (V2)', async () => {
    const { text, harness } = await openHandover({
      ...signing,
      status: 1,
      version: 2,
      versionLabel: 'V2',
      qualityPhase: 1,
      qualityPhaseName: 'عمل الأقسام',
      qualityApprovedAt: null,
      canConfirmHandover: false,
      approvals: [],
      handedOverAt: '2026-12-10T08:00:00',
      handedOverByName: 'موظف الديوان',
    });
    expect(text()).toContain('سُلِّم الإصدار الأول — أكّد التسليم: موظف الديوان');
    expect(text()).toContain('إصدار V2');
    expect(text()).not.toContain('لم تُؤكَّد الطباعة والأرشفة بعد');
    expect(harness.routeNativeElement!.querySelectorAll('.milestones li.done')).toHaveLength(4);
  });

  it('explains a rejected handover sent back to the departments', async () => {
    const rejected: StudyProject = {
      ...signing,
      qualityPhase: 1,
      qualityPhaseName: 'عمل الأقسام',
      approvals: [
        row({
          id: 1,
          decision: 4,
          decisionName: 'مرفوض',
          signerName: 'رئيس إدارة المشاريع',
          decidedAt: '2026-12-06T09:00:00',
          note: 'نقص في الكميات',
        }),
      ],
    };
    const { text } = await openHandover(rejected);
    expect(text()).toContain('رُفض تسليم المشروع');
    expect(text()).toContain('«نقص في الكميات»');
  });

  it('waits for print-and-archive before the handover, with a link for whoever can open it', async () => {
    const { text, harness } = await openHandover({
      ...signing,
      qualityPhase: 4,
      qualityPhaseName: 'بانتظار الطباعة والأرشفة',
      canConfirmHandover: false,
    });
    expect(text()).toContain('لم تُؤكَّد الطباعة والأرشفة بعد');
    expect(text()).toContain('بعد تأكيدها يؤكد الديوان أو التنسيق والارتباط التسليم');
    const links = [...harness.routeNativeElement!.querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/studies/projects/7/archive');
  });

  it('shows the drawings tab read-only (no print) when the archive page is allowed', async () => {
    const { tabs, page, harness, text } = await openHandover();
    expect(tabs()).toContain('المخططات');
    page.tab.set('drawings');
    harness.detectChanges();
    expect(text()).toContain('المسقط الأفقي');
    expect(
      [...harness.routeNativeElement!.querySelectorAll('button')].some(
        (b) => b.textContent!.trim() === 'طباعة',
      ),
    ).toBe(false);
  });

  it('hides the drawings tab when the archive page is refused (403), and never asks without the permission', async () => {
    const refused = await openHandover(
      signing,
      { viewArchive: true },
      throwError(() => ({ status: 403, message: 'لا صلاحية' })),
    );
    expect(refused.tabs()).not.toContain('المخططات');
    expect(refused.text()).not.toContain('لا صلاحية');

    TestBed.resetTestingModule();
    const none = await openHandover(signing, {});
    expect(none.service.archive).not.toHaveBeenCalled();
    expect(none.tabs()).not.toContain('المخططات');
  });
});
