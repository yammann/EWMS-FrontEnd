import { AppPermission } from '@core/constants/access';
import { AppNotification } from '@core/models/notification.models';
import { notificationRoute } from './notification.service';

const note = (
  relatedEntityType: string,
  relatedEntityId: number | null,
  type = 'StudyNextStepReady',
) => ({ id: 1, type, relatedEntityType, relatedEntityId }) as unknown as AppNotification;

describe('notificationRoute for studies', () => {
  it('opens the study document the notification points to', () => {
    expect(notificationRoute(note('StudyRequest', 20), false)).toBe('/studies/requests/20');
    expect(notificationRoute(note('StudyAssignment', 16), false)).toBe('/studies/assignments/16');
    expect(notificationRoute(note('StudyResponse', 13), false)).toBe('/studies/responses/13');
    expect(notificationRoute(note('StudyStartOrder', 9), false)).toBe('/studies/start-orders/9');
    expect(notificationRoute(note('StudyDiwanTransaction', 6), false)).toBe('/studies/diwan/6');
    expect(notificationRoute(note('StudyDesignApproval', 7), false)).toBe(
      '/studies/design-approvals/7',
    );
    expect(notificationRoute(note('StudyProject', 7), false)).toBe('/studies/projects/7');
  });

  it('opens my study tasks for a task notification, and falls back to the profile without an id', () => {
    expect(notificationRoute(note('StudyTask', 5, 'StudyTaskAssigned'), false)).toBe(
      '/studies/my-tasks',
    );
    expect(notificationRoute(note('StudyRequest', null), false)).toBe('/profile');
  });

  it('opens a reactivated project, task list or signature queue according to the recipient', () => {
    const reactivated = note('StudyProject', 7, 'StudyProjectReactivated');
    expect(
      notificationRoute(reactivated, false, (p) => p === AppPermission.ViewStudyProjects),
    ).toBe('/studies/projects/7');
    expect(
      notificationRoute(reactivated, false, (p) => p === AppPermission.UpdateStudyTaskProgress),
    ).toBe('/studies/my-tasks');
    expect(notificationRoute(reactivated, false, () => false)).toBe('/notifications');
    expect(
      notificationRoute(note('StudyProjectApproval', 7, 'StudyProjectReactivated'), false),
    ).toBe('/studies/approvals');
  });

  it('opens the print-and-archive page and the handover page of the project (2026-12-05)', () => {
    expect(notificationRoute(note('StudyProjectArchive', 7), false)).toBe(
      '/studies/projects/7/archive',
    );
    expect(
      notificationRoute(note('StudyProjectHandover', 7, 'StudyApprovalRequested'), false),
    ).toBe('/studies/projects/7/handover');
    // قرار التسليم (سُلِّم / رُفض) يبقى على صفحة المشروع
    expect(notificationRoute(note('StudyProject', 7, 'StudyDocumentDecided'), false)).toBe(
      '/studies/projects/7',
    );
    expect(notificationRoute(note('StudyProjectArchive', null), false)).toBe('/profile');
  });

  it('opens the schedule tab when it is my turn to sign the execution schedule (2026-12-10)', () => {
    expect(notificationRoute(note('StudyProject', 7, 'StudyApprovalRequested'), false)).toBe(
      '/studies/projects/7?tab=schedule',
    );
    // اكتمال التواقيع أو رفضها يبقى على صفحة المشروع
    expect(notificationRoute(note('StudyProject', 7, 'StudyNextStepReady'), false)).toBe(
      '/studies/projects/7',
    );
  });

  it('opens supervision records by RelatedEntityType, with the tab the notice is about', () => {
    const route = (entity: string, id: number | null, type: string) =>
      notificationRoute(note(entity, id, type), false);
    expect(route('SupervisionReadyStudies', 9, 'SupervisionStudyReady')).toBe(
      '/supervision/projects?tab=ready',
    );
    // النوع نفسه لمتابع المشروع حين يتغيّر إصدار الدراسة: صفحة المشروع
    expect(route('SupervisionProject', 9, 'SupervisionStudyReady')).toBe('/supervision/projects/9');
    expect(route('SupervisionVisit', 4, 'SupervisionVisitAssigned')).toBe('/supervision/visits/4');
    expect(route('SupervisionContract', 5, 'SupervisionContractTime')).toBe(
      '/supervision/contracts/5',
    );
    expect(route('SupervisionContract', 5, 'SupervisionFindingsOverdue')).toBe(
      '/supervision/contracts/5?tab=findings',
    );
    expect(route('SupervisionContract', 5, 'SupervisionQuantitiesConsumed')).toBe(
      '/supervision/contracts/5?tab=quantities',
    );
    expect(route('SupervisionContract', 5, 'SupervisionNextStep')).toBe(
      '/supervision/contracts/5?tab=acceptance',
    );
    expect(route('SupervisionContract', 5, 'SupervisionWarrantyEnding')).toBe(
      '/supervision/contracts/5?tab=acceptance',
    );
    expect(route('SupervisionDocument', 45, 'SupervisionApprovalRequested')).toBe(
      '/supervision/open/45',
    );
    expect(route('SupervisionTender', 3, 'SupervisionTenderStep')).toBe('/supervision/tenders/3');
    expect(route('SupervisionContract', null, 'SupervisionContractTime')).toBe('/profile');
  });

  it('keeps a project follower who cannot see tenders on the notifications page', () => {
    const note62 = note('SupervisionTender', 3, 'SupervisionTenderAlert');
    expect(notificationRoute(note62, false, () => false)).toBe('/notifications');
    expect(notificationRoute(note62, false, (p) => p === 'ViewSupervisionTenders')).toBe(
      '/supervision/tenders/3',
    );
  });

  it('أمر معتمد ينتظر ملحقه: تبويب أوامر التغيير لا الاستلام', () => {
    const notice = {
      ...note('SupervisionContract', 5, 'SupervisionNextStep'),
      title: 'أمر تغيير ينتظر ملحق العقد',
    };
    expect(notificationRoute(notice, false, () => true)).toBe(
      '/supervision/contracts/5?tab=changes',
    );
  });

  it('sends a department that cannot see contracts to the acceptance steps alone', () => {
    const route = (...held: string[]) =>
      notificationRoute(note('SupervisionContract', 5, 'SupervisionNextStep'), false, (p) =>
        held.includes(p),
      );
    expect(route('ViewSupervisionContracts')).toBe('/supervision/contracts/5?tab=acceptance');
    expect(route('ViewSupervisionPriceMatches')).toBe('/supervision/contracts/5/acceptance');
    // من يوقّع يرى خطوات الاستلام أيضاً
    expect(route('SignSupervisionAsFinance')).toBe('/supervision/contracts/5/acceptance');
    expect(route('ViewSupervisionProjects')).toBe('/notifications');
  });
});
