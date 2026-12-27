import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ToastService } from '@shared/ui/toast.service';
import { StudyAccess } from '../../data-access/study-access';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StudyProject } from '../../data-access/studies.models';
import { StudyProjectPage } from './study-project-page';

const cancelled: StudyProject = {
  id: 7,
  code: 'ST-007',
  name: 'مشروع تجريبي',
  startOrderId: 1,
  startOrderNumber: 'PIO-1',
  branchId: 1,
  branchName: 'الدراسات',
  managerUserId: 2,
  managerName: 'مدير',
  plannedStartDate: '2026-01-01',
  plannedEndDate: '2026-12-01',
  actualStartDate: null,
  actualEndDate: null,
  status: 4,
  statusName: 'ملغى',
  progress: 0,
  createdByName: '',
  createdAt: '2026-01-01',
  updatedAt: null,
  rowVersion: '',
  qualityPhase: 1,
  qualityPhaseName: 'عمل الأقسام',
  qualityReferredAt: null,
  qualityReturnedAt: null,
  qualityReturnReason: null,
  qualityApprovedAt: null,
  qualityApprovedByName: null,
  scheduleSubmittedAt: null,
  scheduleSubmittedByName: null,
  archivedAt: null,
  archivedByName: null,
  canViewSchedule: false,
  canUploadSchedule: false,
  canSubmitSchedule: false,
  scheduleFiles: [],
  canEdit: false,
  canDelete: true,
  canCancel: false,
  canReactivate: true,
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
  departments: [],
  stages: [],
  approvals: [],
};

/** مشروع جارٍ عند ضبط الجودة، لقسم الجودة: يعتمد أو يعيد */
const atQuality: StudyProject = {
  ...cancelled,
  status: 1,
  statusName: 'جارٍ',
  canDelete: false,
  canReactivate: false,
  qualityPhase: 2,
  qualityPhaseName: 'عند ضبط الجودة',
  qualityReferredAt: '2026-11-20T08:00:00',
  canApproveQuality: true,
  canReturnFromQuality: true,
};

/** اعتمدته الجودة ولم يُرفع الجدول الزمني لتنفيذ المشروع: التخطيط يرفع ملفي PDF وXML */
const awaitingSchedule: StudyProject = {
  ...atQuality,
  qualityPhase: 3,
  qualityPhaseName: 'بانتظار الجدول الزمني لتنفيذ المشروع',
  qualityApprovedAt: '2026-11-25T08:00:00',
  qualityApprovedByName: 'رئيس الجودة',
  canApproveQuality: false,
  canReturnFromQuality: false,
  canUploadSchedule: true,
};

async function openProject(
  project: StudyProject = cancelled,
  access: Record<string, boolean> = {},
) {
  const reactivation = new Subject<StudyProject>();
  const deletion = new Subject<{ message: string }>();
  const service = {
    get: vi.fn(() => of(project)),
    projectTasks: () => of({ tasks: [], total: 0, truncated: false }),
    reactivate: vi.fn(() => reactivation),
    remove: vi.fn(() => deletion),
    referToQuality: vi.fn(() => of(project)),
    approveQuality: vi.fn(() => of(project)),
    returnFromQuality: vi.fn(() => of(project)),
    approveSchedule: vi.fn(() => of(project)),
    returnSchedule: vi.fn(() => of(project)),
    approveQualityAsBranchHead: vi.fn(() => of(project)),
    returnQualityAsBranchHead: vi.fn(() => of(project)),
    changeProjectEndDate: vi.fn(() => of(project)),
    reopen: vi.fn(() => of({ ...project, version: 2, versionLabel: 'V2' })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'studies/projects/:id', component: StudyProjectPage }]),
      { provide: StudyProjectsService, useValue: service },
      { provide: StudyAccess, useValue: { can: () => access } },
      { provide: StudyDocumentsService, useValue: { responseNumberOf: () => of(null) } },
      { provide: AuthService, useValue: { hasPermission: () => false } },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const page = await harness.navigateByUrl('/studies/projects/7', StudyProjectPage);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const toasts = TestBed.inject(ToastService).toasts;
  const confirm = TestBed.inject(ConfirmService);
  const actionButton = (selector: string) =>
    harness.routeNativeElement!.querySelector(selector)!.closest('button')!;
  return {
    harness,
    page,
    service,
    confirm,
    toasts,
    reactivation,
    deletion,
    navigate,
    actionButton,
  };
}

describe('StudyProjectPage action feedback', () => {
  it.each(['reactivate', 'delete'] as const)(
    'keeps %s idle when its confirmation is dismissed',
    async (action) => {
      const { page, service, confirm, toasts } = await openProject();
      const decision = action === 'reactivate' ? page.reactivateProject(cancelled) : page.remove();
      expect(confirm.current()?.action).toBe(action);
      expect(page.busy()).toBe(false);
      confirm.answer(false);
      await decision;
      expect(service.reactivate).not.toHaveBeenCalled();
      expect(service.remove).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);
    },
  );

  it.each(['reactivate', 'delete'] as const)(
    'clears only the pending %s state on server error and allows retry',
    async (action) => {
      const { page, confirm, toasts, harness, actionButton, reactivation, deletion } =
        await openProject();
      const decision = action === 'reactivate' ? page.reactivateProject(cancelled) : page.remove();
      confirm.answer(true);
      await decision;
      harness.detectChanges();
      const deleteButton = actionButton('app-delete-action-content');
      const reactivateButton = actionButton('button[appAction="reactivate"]');
      expect(deleteButton.getAttribute('aria-busy')).toBe(String(action === 'delete'));
      expect(reactivateButton.getAttribute('aria-busy')).toBe(String(action === 'reactivate'));
      expect(toasts()).toEqual([]);
      (action === 'delete' ? deletion : reactivation).error(new Error('تعذّر التنفيذ'));
      harness.detectChanges();
      expect(page.busy()).toBe(false);
      expect(reactivateButton.disabled || deleteButton.disabled).toBe(false);
      expect(page.actionError()).toBe('تعذّر التنفيذ');
      expect(toasts()).toEqual([]);
    },
  );

  it('shows reactivation success and the updated status after the server response', async () => {
    const { page, service, confirm, toasts, reactivation } = await openProject();
    const active: StudyProject = {
      ...cancelled,
      status: 1,
      statusName: 'جارٍ',
      canReactivate: false,
    };
    service.get.mockReturnValue(of(active));
    const decision = page.reactivateProject(cancelled);
    confirm.answer(true);
    await decision;
    expect(service.reactivate).toHaveBeenCalledWith(cancelled.id);
    reactivation.next(active);
    reactivation.complete();
    expect(page.project()?.canReactivate).toBe(false);
    expect(page.busy()).toBe(false);
    expect(toasts()).toMatchObject([{ type: 'success', action: 'reactivate' }]);
  });

  it('navigates and shows deletion success only after the server confirms it', async () => {
    const { page, service, confirm, deletion, toasts, navigate } = await openProject();
    const decision = page.remove();
    confirm.answer(true);
    await decision;
    expect(service.remove).toHaveBeenCalledWith(cancelled.id);
    expect(navigate).not.toHaveBeenCalled();
    expect(toasts()).toEqual([]);
    deletion.next({ message: 'حُذف المشروع' });
    deletion.complete();
    expect(page.busy()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/studies/projects']);
    expect(toasts()).toMatchObject([{ type: 'success', action: 'delete' }]);
  });
});

describe('StudyProjectPage quality step', () => {
  it('shows the quality step and lets the quality department approve after confirming', async () => {
    const { harness, page, service, confirm, toasts } = await openProject(atQuality);
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('المشروع عند ضبط الجودة');
    expect(text).toContain('اعتماد ضبط الجودة');
    expect(text).toContain('إعادة إلى الأقسام');
    expect(text).not.toContain('إحالة إلى ضبط الجودة');

    const decision = page.approveQuality(atQuality);
    confirm.answer(true);
    await decision;
    expect(service.approveQuality).toHaveBeenCalledWith(atQuality.id);
    expect(toasts()).toMatchObject([{ type: 'success', action: 'save' }]);
  });

  it('returns the project to the departments with the typed reason', async () => {
    const { page, service } = await openProject(atQuality);
    page.dialog.set('qualityReturn');
    page.returnFromQuality('مراجعة الكميات');
    expect(service.returnFromQuality).toHaveBeenCalledWith(atQuality.id, 'مراجعة الكميات');
    expect(page.dialog()).toBeNull();
  });

  it('shows the last return reason while the departments fix their stages', async () => {
    const returned: StudyProject = {
      ...atQuality,
      qualityPhase: 1,
      qualityPhaseName: 'عمل الأقسام',
      canApproveQuality: false,
      canReturnFromQuality: false,
      canReferToQuality: true,
      qualityReturnedAt: '2026-11-25T08:00:00',
      qualityReturnReason: 'نقص في جدول الكميات',
    };
    const { harness } = await openProject(returned);
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('«نقص في جدول الكميات»');
    expect(text).toContain('إحالة إلى ضبط الجودة');
  });
});

describe('StudyProjectPage quality branch-head signature (2026-12-12)', () => {
  const signer = (
    sortOrder: number,
    signerRole: number,
    signerRoleName: string,
    decided: boolean,
    canDecide = false,
  ) =>
    ({
      id: sortOrder,
      signerRole,
      signerRoleName,
      sortOrder,
      decision: decided ? 2 : 1,
      decisionName: decided ? 'موافق' : 'بانتظار',
      signerUserId: decided ? 3 : null,
      signerName: decided ? 'رئيس الجودة' : null,
      jobTitle: null,
      hasSignature: decided,
      decidedAt: decided ? '2026-12-12T08:00:00Z' : null,
      note: null,
      canDecide,
    }) as StudyProject['approvals'][number];
  /** اعتمدته الجودة وينتظر رئيس الفرع: لرئيس الفرع زرّا التوقيع والإعادة */
  const awaiting: StudyProject = {
    ...atQuality,
    qualityPhaseName: 'اعتمده ضبط الجودة — بانتظار توقيع رئيس الفرع',
    qualityApprovedAt: '2026-12-12T08:00:00Z',
    qualityApprovedByName: 'رئيس الجودة',
    canApproveQuality: false,
    canReturnFromQuality: false,
    canApproveQualityAsBranchHead: true,
    canReturnQualityAsBranchHead: true,
    qualityApprovals: [signer(2, 4, 'رئيس الفرع', false, true), signer(1, 7, 'ضبط الجودة', true)],
  };
  const labels = (harness: RouterTestingHarness) =>
    [...harness.routeNativeElement!.querySelectorAll('.header-actions button')].map((b) =>
      b.textContent!.trim(),
    );

  it('lets the branch head sign the quality approval or return it with a reason', async () => {
    const { harness, page, service, confirm, toasts } = await openProject(awaiting);
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('بانتظار توقيع رئيس الفرع');
    expect(text).not.toContain('المشروع عند ضبط الجودة');
    expect(labels(harness)).toEqual(
      expect.arrayContaining(['توقيع الاعتماد', 'إعادة إلى ضبط الجودة']),
    );
    expect(labels(harness)).not.toContain('اعتماد ضبط الجودة');
    // سطرا التوقيع بترتيبهما: ضبط الجودة ثم رئيس الفرع
    const rows = [...harness.routeNativeElement!.querySelectorAll('.signers li strong')].map((s) =>
      s.textContent!.trim(),
    );
    expect(rows).toEqual(['ضبط الجودة', 'رئيس الفرع']);

    const done = page.approveQualityAsBranchHead(awaiting);
    confirm.answer(true);
    await done;
    expect(service.approveQualityAsBranchHead).toHaveBeenCalledWith(7);
    expect(toasts()).toMatchObject([{ type: 'success', action: 'save' }]);
    page.dialog.set('qualityBranchHeadReturn');
    page.returnQualityAsBranchHead('التقرير ناقص');
    expect(service.returnQualityAsBranchHead).toHaveBeenCalledWith(7, 'التقرير ناقص');
    expect(page.dialog()).toBeNull();
  });

  it('tells the quality department it waits for the branch head, with no approval buttons', async () => {
    const { harness } = await openProject({
      ...awaiting,
      canApproveQualityAsBranchHead: false,
      canReturnQualityAsBranchHead: false,
      qualityApprovals: [signer(1, 7, 'ضبط الجودة', true), signer(2, 4, 'رئيس الفرع', false)],
    });
    expect(harness.routeNativeElement!.textContent).toContain('بانتظار توقيع رئيس الفرع');
    expect(labels(harness)).not.toEqual(expect.arrayContaining(['توقيع الاعتماد']));
    expect(labels(harness)).not.toEqual(expect.arrayContaining(['اعتماد ضبط الجودة']));
  });

  it('shows the branch head return reason to the quality department until it approves again', async () => {
    const returned: StudyProject = {
      ...atQuality,
      qualityBranchHeadReturnedAt: '2026-12-12T09:00:00Z',
      qualityBranchHeadReturnReason: 'التقرير ناقص',
    };
    const { harness } = await openProject(returned);
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('أعاد رئيس الفرع اعتماد ضبط الجودة');
    expect(text).toContain('«التقرير ناقص»');
    expect(text).toContain('المشروع عند ضبط الجودة');
  });

  it('drops an old branch head return after a new referral to quality', async () => {
    const { harness } = await openProject({
      ...atQuality,
      qualityReferredAt: '2026-12-13T08:00:00Z',
      qualityBranchHeadReturnedAt: '2026-12-12T09:00:00Z',
      qualityBranchHeadReturnReason: 'التقرير ناقص',
    });
    expect(harness.routeNativeElement!.textContent).not.toContain('أعاد رئيس الفرع');
  });
});

describe('StudyProjectPage execution schedule step', () => {
  const tabs = (harness: RouterTestingHarness) =>
    [...harness.routeNativeElement!.querySelectorAll('[role="tab"]')].map((t) =>
      t.textContent!.trim(),
    );

  it('points to the schedule upload after the quality approval and opens its tab', async () => {
    const { harness, page, navigate } = await openProject(awaitingSchedule);
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('اعتمد ضبط الجودة المشروع');
    expect(text).toContain('رفع الجدول الزمني لتنفيذ المشروع');
    expect(tabs(harness)).toContain('الجدول الزمني لتنفيذ المشروع');

    const open = [
      ...harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('.state-note button'),
    ].find((b) => b.textContent!.includes('الجدول الزمني لتنفيذ المشروع'))!;
    open.click();
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { tab: 'schedule' } }),
    );
    page.tab.set('schedule');
    harness.detectChanges();
    expect(page.activeTab()).toBe('schedule');
    expect(
      harness.routeNativeElement!.querySelector('app-study-project-schedule-panel'),
    ).not.toBeNull();
  });

  it('hides the tab from whoever can neither view nor upload the schedule', async () => {
    const { harness, page } = await openProject({ ...awaitingSchedule, canUploadSchedule: false });
    expect(tabs(harness)).not.toContain('الجدول الزمني لتنفيذ المشروع');
    page.tab.set('schedule');
    harness.detectChanges();
    expect(page.activeTab()).toBe('stages');
  });

  const signing: StudyProject = {
    ...awaitingSchedule,
    qualityPhase: 4,
    qualityPhaseName: 'بانتظار اعتماد الجدول الزمني لتنفيذ المشروع',
    canUploadSchedule: false,
    canViewSchedule: true,
    scheduleSubmittedAt: '2026-11-28T09:00:00',
    scheduleSubmittedByName: 'مخطط المشاريع',
    scheduleApprovedAt: null,
  };

  it('waits for the schedule signatures by track, with no print-and-archive link yet (2026-12-10)', async () => {
    const { harness } = await openProject(signing, { viewArchive: true });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('بانتظار اعتماد الجدول الزمني لتنفيذ المشروع');
    expect(text).toContain('مخطط المشاريع');
    expect(text).toContain('إدارة التصميم ثم إدارة المشاريع ثم رئيس الفرع');
    const links = [...harness.routeNativeElement!.querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).not.toContain('/studies/projects/7/archive');
    expect(tabs(harness)).toContain('الجدول الزمني لتنفيذ المشروع');
  });

  it('names the four regional schedule signers', async () => {
    const { harness } = await openProject({ ...signing, track: 2 });
    expect(harness.routeNativeElement!.textContent).toContain(
      'ضبط الجودة ثم التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع',
    );
  });

  it('lets the signer whose turn it is approve, or return with a reason', async () => {
    const { harness, page, service, confirm } = await openProject({
      ...signing,
      canApproveSchedule: true,
      canReturnSchedule: true,
    });
    const labels = [...harness.routeNativeElement!.querySelectorAll('.header-actions button')].map(
      (b) => b.textContent!.trim(),
    );
    expect(labels).toEqual(expect.arrayContaining(['اعتماد الجدول', 'إعادة الجدول']));
    const done = page.approveSchedule(page.project()!);
    confirm.answer(true);
    await done;
    expect(service.approveSchedule).toHaveBeenCalledWith(7);
    page.returnSchedule('التواريخ ناقصة');
    expect(service.returnSchedule).toHaveBeenCalledWith(7, 'التواريخ ناقصة');
  });

  it('shows the returned schedule with its reason and who rejected it', async () => {
    const rejectedRow = {
      id: 41,
      signerRole: 6,
      signerRoleName: 'إدارة التصميم',
      sortOrder: 1,
      decision: 4 as const,
      decisionName: 'مرفوض',
      signerUserId: 4,
      signerName: 'رئيس التصميم',
      jobTitle: null,
      hasSignature: false,
      decidedAt: '2026-12-09T09:00:00',
      note: 'التواريخ ناقصة',
      canDecide: false,
    };
    const { harness } = await openProject({
      ...awaitingSchedule,
      scheduleReturnedAt: '2026-12-09T09:00:00',
      scheduleReturnReason: 'التواريخ ناقصة',
      scheduleApprovals: [rejectedRow],
    });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('أُعيد الجدول');
    expect(text).toContain('إدارة التصميم');
    expect(text).toContain('«التواريخ ناقصة»');
  });

  it('points to print-and-archive once every signature is in', async () => {
    const { harness } = await openProject(
      {
        ...signing,
        scheduleApprovedAt: '2026-12-01T09:00:00',
        scheduleApprovedByName: 'رئيس الفرع',
      },
      { viewArchive: true },
    );
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('اعتُمد الجدول بكامل تواقيعه');
    expect(text).toContain('الخطوة التالية: الطباعة والأرشفة');
    const links = [...harness.routeNativeElement!.querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/studies/projects/7/archive');
  });

  it('hides the archive link from whoever cannot open the print-and-archive page', async () => {
    const { harness } = await openProject({
      ...signing,
      scheduleApprovedAt: '2026-12-01T09:00:00',
    });
    const links = [...harness.routeNativeElement!.querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).not.toContain('/studies/projects/7/archive');
  });
});

describe('StudyProjectPage print-and-archive and handover steps', () => {
  const archived: StudyProject = {
    ...atQuality,
    qualityPhase: 5,
    qualityPhaseName: 'طُبعت المخططات وأُرشفت',
    canApproveQuality: false,
    canReturnFromQuality: false,
    archivedAt: '2026-12-05T08:00:00',
    archivedByName: 'مكتب الطباعة',
  };
  const rejectedRow = {
    id: 31,
    signerRole: 8,
    signerRoleName: 'إدارة المشاريع',
    sortOrder: 1,
    decision: 4 as const,
    decisionName: 'مرفوض',
    signerUserId: 4,
    signerName: 'رئيس إدارة المشاريع',
    jobTitle: null,
    hasSignature: true,
    decidedAt: '2026-12-06T09:00:00',
    note: 'نقص في جدول الكميات',
    canDecide: false,
  };

  it('says the handover waits for the diwan or coordination and links its page', async () => {
    const { harness } = await openProject(archived);
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('طُبعت المخططات وأُرشفت');
    expect(text).toContain('مكتب الطباعة');
    expect(text).toContain('المشروع بانتظار تأكيد التسليم من الديوان أو التنسيق والارتباط');
    const links = [...harness.routeNativeElement!.querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/studies/projects/7/handover');
  });

  it('labels the handover link «تأكيد التسليم» for whoever confirms it', async () => {
    const { harness } = await openProject({ ...archived, canConfirmHandover: true });
    const link = [...harness.routeNativeElement!.querySelectorAll('a')].find(
      (a) => a.getAttribute('href') === '/studies/projects/7/handover',
    );
    expect(link?.textContent?.trim()).toBe('تأكيد التسليم');
  });

  it('shows the rejection note after a rejected handover, not the old quality return', async () => {
    const { harness } = await openProject({
      ...archived,
      qualityPhase: 1,
      qualityPhaseName: 'عمل الأقسام',
      archivedAt: '2026-12-05T08:00:00',
      qualityReferredAt: '2026-11-20T08:00:00',
      qualityReturnedAt: '2026-11-18T08:00:00',
      qualityReturnReason: 'سبب قديم',
      approvals: [rejectedRow],
    });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('رُفض تسليم المشروع');
    expect(text).toContain('«نقص في جدول الكميات»');
    expect(text).not.toContain('سبب قديم');
  });

  it('drops the rejection note once the project is referred to quality again', async () => {
    const { harness } = await openProject({
      ...archived,
      qualityPhase: 1,
      qualityPhaseName: 'عمل الأقسام',
      qualityReferredAt: '2026-12-08T08:00:00',
      qualityReturnedAt: '2026-12-09T08:00:00',
      qualityReturnReason: 'إعادة جديدة',
      approvals: [rejectedRow],
    });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).not.toContain('رُفض تسليم المشروع');
    expect(text).toContain('«إعادة جديدة»');
  });

  it('links the handover page from a completed project', async () => {
    const { harness } = await openProject({
      ...archived,
      status: 3,
      statusName: 'مكتمل',
      actualEndDate: '2026-12-10',
    });
    const text = harness.routeNativeElement!.textContent!;
    expect(text).toContain('المشروع مكتمل وسُلِّم في 2026/12/10');
    const links = [...harness.routeNativeElement!.querySelectorAll('a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(links).toContain('/studies/projects/7/handover');
  });
});

describe('StudyProjectPage versions and end date (2026-12-20)', () => {
  const delivered: StudyProject = {
    ...cancelled,
    status: 3,
    statusName: 'مكتمل',
    canDelete: false,
    canReactivate: false,
    qualityPhase: 5,
    qualityPhaseName: 'طُبعت المخططات وأُرشفت — بانتظار تأكيد التسليم',
    actualEndDate: '2026-12-10',
    version: 1,
    versionLabel: 'V1',
    canReopen: true,
  };
  const reopenedProject: StudyProject = {
    ...cancelled,
    status: 1,
    statusName: 'جارٍ',
    canDelete: false,
    canReactivate: false,
    rowVersion: 'AA==',
    version: 2,
    versionLabel: 'V2',
    canChangeEndDate: true,
    versionHistory: [
      {
        version: 2,
        versionLabel: 'V2',
        reason: 'ملاحظات الجهة المستفيدة',
        reopenedByName: 'مدير المشاريع',
        reopenedAt: '2026-12-22T08:00:00',
        previousPlannedEndDate: '2026-12-01',
        previousActualEndDate: '2026-12-10',
        completedAt: null,
      },
    ],
    endDateHistory: [
      {
        id: 1,
        entityType: 5,
        entityTypeName: 'مشروع',
        entityId: 7,
        title: 'مشروع تجريبي',
        oldEndDate: '2026-11-01',
        newEndDate: '2026-12-01',
        reason: 'تأخر المسح',
        changedByName: 'مدير المشاريع',
        changedAt: '2026-10-20T08:00:00',
      },
    ],
  };
  const text = (harness: RouterTestingHarness) => harness.routeNativeElement!.textContent!;
  const links = (harness: RouterTestingHarness) =>
    [...harness.routeNativeElement!.querySelectorAll('a')].map((a) => a.getAttribute('href'));

  it('reopens a delivered project as the next version with a reason and a new end', async () => {
    const { harness, page, service, toasts } = await openProject(delivered);
    expect(text(harness)).toContain('إعادة فتح المشروع');
    expect(page.nextVersion()).toBe('V2');
    page.reopenProject(delivered, { date: '2027-02-01', reason: 'ملاحظات' });
    expect(service.reopen).toHaveBeenCalledWith(7, {
      reason: 'ملاحظات',
      plannedEndDate: '2027-02-01',
    });
    expect(toasts().at(-1)?.message).toBe('أُعيد فتح المشروع كإصدار V2');
  });

  it('explains the reopened round and never points to a new handover', async () => {
    const { harness, page } = await openProject(reopenedProject);
    expect(text(harness)).toContain('أُعيد فتح المشروع كإصدار V2');
    expect(text(harness)).toContain('«ملاحظات الجهة المستفيدة»');
    expect(text(harness)).toContain('نسبة إنجاز الإصدار V2');
    expect(links(harness)).not.toContain('/studies/projects/7/handover');
    expect(page.qualityApprovalsHint()).toContain('يكمل الإصدار V2');
  });

  it('says a finished V2 was completed by the branch head signature', async () => {
    const { harness } = await openProject({
      ...delivered,
      version: 2,
      versionLabel: 'V2',
      canReopen: false,
    });
    expect(text(harness)).toContain('اكتمل الإصدار V2 في 2026/12/10');
    expect(text(harness)).not.toContain('بانتظار تأكيد التسليم');
    expect(links(harness)).not.toContain('/studies/projects/7/handover');
  });

  it('asks the branch head to complete the version, not to move it to the schedule', async () => {
    const waiting = { ...reopenedProject, qualityPhase: 2 as const };
    const { page, confirm, service } = await openProject(waiting);
    const signing = page.approveQualityAsBranchHead(waiting);
    expect(confirm.current()?.message).toContain('يكتمل الإصدار V2 بتوقيعك');
    confirm.answer(true);
    await signing;
    expect(service.approveQualityAsBranchHead).toHaveBeenCalledWith(7);
  });

  it('sends the end date with its reason and row version', async () => {
    const { harness, page, service } = await openProject(reopenedProject);
    expect(text(harness)).toContain('تعديل النهاية');
    expect(text(harness)).toContain('تعديلات المدة (1)');
    page.changeEndDate(reopenedProject, { date: '2027-01-15', reason: 'تأخر المسح' });
    expect(service.changeProjectEndDate).toHaveBeenCalledWith(7, {
      endDate: '2027-01-15',
      reason: 'تأخر المسح',
      rowVersion: 'AA==',
    });
  });
});

describe('StudyProjectPage drawings tab', () => {
  const tabs = (harness: RouterTestingHarness) =>
    [...harness.routeNativeElement!.querySelectorAll('[role="tab"]')].map((t) =>
      t.textContent!.trim(),
    );
  const regional: StudyProject = { ...atQuality, track: 2, studyBranchName: 'الشمالية' };

  it('shows the drawings tab on a regional project too (coordination uploads them, 2026-12-05)', async () => {
    const { harness } = await openProject(regional, { viewDrawings: true });
    expect(tabs(harness)).toContain('المخططات');
  });

  it('still hides it from whoever cannot view drawings', async () => {
    const { harness } = await openProject(regional);
    expect(tabs(harness)).not.toContain('المخططات');
  });
});
