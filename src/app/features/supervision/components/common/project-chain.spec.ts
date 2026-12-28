import { supervisionTest, paged } from '../../testing/supervision-testing';
import { ProjectChain } from './project-chain';

const PROJECT = {
  id: 1,
  status: 1,
  createdAt: '2026-12-10T09:00:00',
  contractsCount: 2,
  openContractsCount: 2,
  heldGuaranteesCount: 0,
  currentBoqId: 7,
  currentBoqVersion: 1,
  allowedStatuses: [],
  canImportBoq: true,
  canAddContract: true,
};
const contract = (id: number, status: number, statusName: string) => ({
  id,
  number: `ع-${id}`,
  title: 'أعمال',
  projectId: 1,
  projectStatus: 1,
  status,
  statusName,
  contractDate: status > 1 ? '2026-12-12' : null,
  certifiedDate: status > 2 ? '2026-12-14' : null,
  commencementDate: status > 3 ? '2026-12-16' : null,
  followUp: { progressPercent: 30, daysLeft: 20, delayDays: 0 },
  canSign: true,
});
const RUNNING = contract(5, 4, 'قيد التنفيذ');
const PREPARING = contract(6, 1, 'قيد الإعداد');

describe('ProjectChain', () => {
  function answerField(t: ReturnType<typeof supervisionTest>) {
    t.answer('SupervisionVisits/GetAll', paged([], 3));
    t.answer('SupervisionDocuments/GetAll', paged([], 1));
    t.answer('SupervisionAcceptances/Progress/5', { contract: {}, openFindings: 0, steps: [] });
  }

  it('follows the furthest contract, and another when chosen', () => {
    const t = supervisionTest();
    const { c, el, fixture, text } = t.create(ProjectChain, { project: PROJECT });
    expect(el.querySelector('app-step-chain')).toBeNull();
    t.answer('SupervisionContracts/GetAll', paged([PREPARING, RUNNING]));
    answerField(t);
    fixture.detectChanges();
    expect(c.current()!.id).toBe(5);
    expect(text()).toContain('3 زيارات، محضر حصر واحد');
    expect(text()).toContain('الخطوة التالية: تابع التنفيذ');
    expect(el.querySelector('.which app-select')!.textContent).toContain(
      'ع-5 — أعمال، قيد التنفيذ',
    );

    c.picked.set(6);
    fixture.detectChanges();
    t.answer('SupervisionContracts/GetAll', paged([PREPARING, RUNNING]));
    fixture.detectChanges();
    expect(text()).toContain('الخطوة التالية: سجّل توقيع العقد');
    expect(el.querySelector('.next a.btn')!.getAttribute('href')).toBe('/supervision/contracts/6');
  });

  it('comes back on the contract it was left on', () => {
    const t = supervisionTest({ query: { contract: '6' } });
    const { c, fixture } = t.create(ProjectChain, { project: PROJECT });
    t.answer('SupervisionContracts/GetAll', paged([PREPARING, RUNNING]));
    fixture.detectChanges();
    expect(c.current()!.id).toBe(6);
  });

  it('asks the page to run what it does in place', () => {
    const t = supervisionTest();
    const { c, fixture, button } = t.create(ProjectChain, { contract: PREPARING });
    const runs: string[] = [];
    c.run.subscribe((step) => runs.push(step));
    t.answer('SupervisionProjects/Get/1', PROJECT);
    fixture.detectChanges();
    button('تسجيل التوقيع')!.click();
    expect(runs).toEqual(['sign']);
  });

  it('stands without what the user may not read or what fails to load', () => {
    const t = supervisionTest({ permissions: ['ViewSupervisionContracts'] });
    const { el, fixture, text } = t.create(ProjectChain, { contract: RUNNING });
    t.http.expectNone((r) => r.url.includes('SupervisionProjects'));
    t.http
      .expectOne((r) => r.url.includes('Acceptances/Progress/5'))
      .flush(null, { status: 500, statusText: 'x' });
    fixture.detectChanges();
    expect(el.querySelectorAll('li.step')).toHaveLength(10);
    expect(el.querySelector('li.running .label')!.textContent).toBe('التنفيذ');
    expect(text()).toContain('تنتهي هذه الخطوة بأرشفة كتاب انتهاء الأعمال');
  });
});
