import { paged, supervisionTest } from '../../testing/supervision-testing';
import { SupervisionProjectPage } from './project-page';

const PROJECT = {
  id: 1,
  branchId: 1,
  branchName: 'دمشق',
  code: 'P-1',
  name: 'مدرسة الميدان',
  studyProjectId: 31,
  studyVersion: 1,
  studyCurrentVersion: 2,
  hasNewerStudyVersion: true,
  executingBranchName: 'فرع الريف',
  ownerName: 'وزارة التربية',
  governorateName: 'دمشق',
  workTypeName: 'إنشاء',
  executionOrderNumber: '44',
  executionOrderDate: '2026-12-20T00:00:00',
  status: 1,
  statusName: 'جارٍ',
  statusReason: null,
  lastActivityAt: '2026-11-01T10:00:00',
  isStale: true,
  contractsCount: 2,
  openContractsCount: 1,
  heldGuaranteesCount: 2,
  followUp: {
    progressPercent: 40,
    progressIsMeasured: true,
    delayedContracts: 0,
    delayDays: 0,
    openFindings: null,
  },
  createdByName: 'مدير',
  createdAt: '2026-12-20T10:00:00',
  rowVersion: 'v1',
  canEdit: true,
  canDelete: false,
  allowedStatuses: [2],
  canViewStudyFiles: true,
  canImportBoq: true,
  canAddContract: true,
};

describe('SupervisionProjectPage', () => {
  function open(project: object = {}, permissions?: string[]) {
    const t = supervisionTest({ permissions });
    const view = t.create(SupervisionProjectPage);
    t.answer('SupervisionProjects/Get/1', { ...PROJECT, ...project });
    view.fixture.detectChanges();
    return { ...t, ...view };
  }

  it('says why it cannot be completed instead of hiding it', () => {
    const { text, button } = open();
    expect(button('إكمال المشروع')).toBeUndefined();
    expect(text()).toContain('عقود لم ينتهِ أمرها (عقد واحد)');
    expect(text()).toContain('كفالات محجوزة (كفالتان)');
    expect(text()).toContain('بلا تحديث');
    expect(text()).toContain('إصدار أحدث: V2');
  });

  it('says why there is no single progress figure, and only then', () => {
    const contract = (id: number, currency: number, progressPercent: number | null) => ({
      ...{
        id,
        projectId: 1,
        number: `${id}/ع`,
        title: 'أعمال',
        status: 4,
        statusName: 'قيد التنفيذ',
      },
      ...{ currency, usdToSypRate: null, projectStatus: 1, items: [], warnings: [] },
      followUp: { progressPercent, daysLeft: 10, delayDays: 0 },
    });
    const contracts = paged([contract(41, 1, 55), contract(42, 2, null)]);
    const t = open({ followUp: { ...PROJECT.followUp, progressPercent: null } });
    expect(t.text()).not.toContain('سعر صرف');
    t.answer('SupervisionContracts/GetAll', contracts);
    t.fixture.detectChanges();
    t.answer('Supervision', paged([]));
    t.fixture.detectChanges();
    expect(t.text()).toContain('ولا سعر صرف في العقد 41/ع،');
  });

  it('suspends with a reason and the row version, then shows what the server returned', () => {
    const { button, el, sent, fixture, text } = open();
    button('تعليق')!.click();
    fixture.detectChanges();
    const box = el.querySelector<HTMLTextAreaElement>('app-reason-dialog textarea')!;
    box.value = 'توقف التمويل';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLFormElement>('app-reason-dialog form')!.dispatchEvent(new Event('submit'));
    const request = sent('PUT', 'SupervisionProjects/Status/1');
    expect(request.request.body).toEqual({ status: 2, reason: 'توقف التمويل', rowVersion: 'v1' });
    request.flush({
      ...PROJECT,
      status: 2,
      statusName: 'معلّق',
      statusReason: 'توقف التمويل',
      allowedStatuses: [1, 4],
    });
    fixture.detectChanges();
    expect(text()).toContain('السبب: توقف التمويل');
    expect(button('استئناف')).toBeDefined();
    expect(el.querySelector('app-reason-dialog')).toBeNull();
  });

  it('names reopening a locked project differently from resuming a suspended one', () => {
    const { button } = open({ status: 3, statusName: 'مكتمل', allowedStatuses: [1] });
    expect(button('إعادة فتح')).toBeDefined();
    expect(button('استئناف')).toBeUndefined();
  });

  it('shows the tabs the user may read', () => {
    const all = open()
      .c.tabs()
      .map((t) => t.id);
    expect(all).toEqual([
      'data',
      'study',
      'boq',
      'tenders',
      'contracts',
      'guarantees',
      'visits',
      'findings',
      'documents',
      'attachments',
      'log',
    ]);
  });

  it('drops the study, bill and log tabs without their permissions', () => {
    const { c } = open({ canViewStudyFiles: false }, ['ViewSupervisionProjects']);
    expect(c.tabs().map((t) => t.id)).toEqual(['data', 'attachments']);
  });
});
