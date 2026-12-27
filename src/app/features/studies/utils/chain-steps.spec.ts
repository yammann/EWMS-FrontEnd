import { StudyChain, StudyProjectStatus, StudyQualityPhase } from '../data-access/studies.models';
import { chainSteps } from './chain-steps';

const chain = (over: Partial<StudyChain> = {}): StudyChain => ({
  requestId: 1,
  requestNumber: 'REQ-26-0001',
  requestStatus: 3,
  assignmentId: 2,
  assignmentNumber: 'IPA-26-0001',
  assignmentStatus: 2,
  responseId: null,
  responseStatus: null,
  startOrderId: null,
  startOrderNumber: null,
  startOrderStatus: null,
  projectId: null,
  projectCode: null,
  projectStatus: null,
  ...over,
});
const keys = (c: StudyChain, n: string | null = null) => chainSteps(c, n).map((s) => s.key);

describe('chainSteps (خطوات سلسلة الدراسة)', () => {
  it('lists the documents in order, with the Diwan step before the start order', () => {
    expect(keys(chain())).toEqual([
      'requests',
      'assignments',
      'responses',
      'diwan',
      'startOrders',
      'project',
    ]);
    const [request, assignment] = chainSteps(chain(), null);
    expect(request).toMatchObject({
      number: 'REQ-26-0001',
      status: 3,
      statusName: 'معتمد',
      link: '/studies/requests/1',
    });
    expect(assignment).toMatchObject({
      number: 'IPA-26-0001',
      status: 2,
      statusName: 'بانتظار الاعتماد',
    });
  });

  it('names the response by its number when known, else by the step name', () => {
    const c = chain({ responseId: 3, responseStatus: 3 });
    expect(chainSteps(c, 'RSP-26-0007')[2].number).toBe('RSP-26-0007');
    expect(chainSteps(c, null)[2].number).toBe('إشعار الرد');
    expect(chainSteps(chain(), 'RSP-26-0007')[2].number).toBeNull();
  });

  it('hides the Diwan step for an older start order issued before Diwan transactions', () => {
    expect(
      keys(chain({ startOrderId: 4, startOrderNumber: 'SO-1', startOrderStatus: 3 })),
    ).not.toContain('diwan');
  });

  it('names the project status from the shared list', () => {
    const project = chainSteps(
      chain({ projectId: 9, projectCode: 'P-1', projectStatus: StudyProjectStatus.Suspended }),
      null,
    ).at(-1);
    expect(project).toMatchObject({
      key: 'project',
      statusName: 'معلّق',
      status: 2,
      link: '/studies/projects/9',
    });
  });

  it('adds the four mandatory project steps once the server sends the quality phase', () => {
    const c = chain({
      projectId: 9,
      projectCode: 'P-1',
      projectStatus: StudyProjectStatus.Running,
      projectQualityPhase: StudyQualityPhase.QualityApproved,
    });
    const steps = chainSteps(c, null);
    expect(steps.slice(-4).map((s) => s.key)).toEqual([
      'quality',
      'schedule',
      'archive',
      'handover',
    ]);
    expect(steps.at(-3)).toMatchObject({ statusName: 'بانتظار الرفع', query: { tab: 'schedule' } });
  });

  it('ends a reopened project (V2) at quality control: no schedule, printing or handover to wait for', () => {
    const v2 = chain({
      projectId: 9,
      projectCode: 'P-1',
      projectStatus: StudyProjectStatus.Running,
      projectVersion: 2,
      projectQualityPhase: StudyQualityPhase.Execution,
      projectScheduleApproved: true,
    });
    const steps = chainSteps(v2, null);
    expect(steps.slice(-2).map((s) => s.key)).toEqual(['project', 'quality']);
    expect(steps.at(-2)!.label).toBe('المشروع V2');
    // الإصدار الأول كما كان، ومعه رقم إصداره
    expect(keys({ ...v2, projectVersion: 1 }).slice(-1)).toEqual(['handover']);
  });

  it('keeps only the request, the project and its steps for a legacy direct-referral project', () => {
    const c = chain({
      track: 2,
      assignmentId: null,
      projectId: 9,
      projectCode: 'P-1',
      projectStatus: StudyProjectStatus.Running,
    });
    expect(keys(c)).toEqual(['requests', 'project']);
  });
});
