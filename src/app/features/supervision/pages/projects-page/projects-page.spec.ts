import { paged, supervisionTest } from '../../testing/supervision-testing';
import { SupervisionProjectsPage } from './projects-page';

const STUDY = {
  studyProjectId: 31,
  code: 'DAM-7',
  name: 'مدرسة',
  version: 1,
  studyBranchName: 'دمشق',
  ownerName: 'وزارة التربية',
  governorateName: 'دمشق',
  workTypeName: 'إنشاء',
};

describe('SupervisionProjectsPage', () => {
  it('opens the ready studies from the delivery notification, and a project from one of them', () => {
    const t = supervisionTest({ query: { tab: 'ready' } });
    const { fixture, button, el } = t.create(SupervisionProjectsPage);
    t.answer('SupervisionProjects/ReadyStudies', paged([STUDY]));
    fixture.detectChanges();
    button('فتح مشروع إشراف')!.click();
    fixture.detectChanges();
    expect(el.querySelector('app-supervision-project-form-dialog')!.textContent).toContain('DAM-7');
  });

  it('opens on the only tab the user has, without a tab bar', () => {
    const t = supervisionTest({ permissions: ['CreateSupervisionProject'] });
    const { c, el } = t.create(SupervisionProjectsPage);
    expect(c.tab()).toBe('ready');
    expect(el.querySelector('[role=tablist], nav')).toBeNull();
  });

  it('marks stale projects and newer study versions in the list', () => {
    const t = supervisionTest();
    const { fixture, text } = t.create(SupervisionProjectsPage);
    t.answer(
      'SupervisionProjects/GetAll',
      paged([
        {
          id: 1,
          code: 'P-1',
          name: 'جسر',
          ownerName: 'البلدية',
          governorateName: 'حمص',
          executionOrderDate: '2026-12-20T00:00:00',
          status: 1,
          statusName: 'جارٍ',
          contractsCount: 2,
          isStale: true,
          lastActivityAt: '2026-10-01T08:00:00',
          hasNewerStudyVersion: true,
          studyCurrentVersion: 3,
          followUp: { progressPercent: 55, delayedContracts: 1, delayDays: 4 },
        },
      ]),
    );
    fixture.detectChanges();
    expect(text()).toContain('بلا تحديث منذ 2026/10/01');
    expect(text()).toContain('للدراسة إصدار أحدث (V3)');
    expect(text()).toContain('متأخر 4 أيام');
  });
});
