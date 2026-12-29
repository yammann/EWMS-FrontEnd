import { SupervisionContract, SupervisionProject } from '../data-access/supervision.models';
import { ContractFacts, chainNodes, leadingContract } from './project-chain';
import { NextSource, nextStep } from './project-next-step';

const CAN = {
  viewProjects: true,
  viewContracts: true,
  viewBoqs: true,
  viewTenders: true,
  createDocument: true,
  viewVisits: true,
  viewQuantities: true,
  viewGuarantees: true,
};
const project = (over: object = {}) =>
  ({
    id: 1,
    status: 1,
    createdAt: '2026-12-10T09:00:00',
    contractsCount: 0,
    openContractsCount: 0,
    heldGuaranteesCount: 0,
    currentBoqId: null,
    currentBoqVersion: null,
    allowedStatuses: [2, 3, 4],
    canImportBoq: true,
    canAddContract: true,
    ...over,
  }) as SupervisionProject;
/** تواريخ العقد بقدر ما بلغه، كما يعيدها الخادم */
const contract = (status: number, over: object = {}) =>
  ({
    id: 4,
    projectId: 1,
    projectStatus: 1,
    status,
    statusName: `حالة ${status}`,
    contractDate: status > 1 && status < 8 ? '2026-12-12T00:00:00' : null,
    certifiedDate: status > 2 && status < 8 ? '2026-12-14T00:00:00' : null,
    commencementDate: status > 3 && status < 8 ? '2026-12-16T00:00:00' : null,
    actualEndDate: status > 4 && status < 8 ? '2026-12-26T00:00:00' : null,
    warrantyStart: null,
    items: [],
    followUp: { progressPercent: null, daysLeft: null, delayDays: 0 },
    canSign: true,
    canCertify: true,
    ...over,
  }) as unknown as SupervisionContract;
const step = (kind: number, over: object = {}) => ({
  kind,
  kindName: `وثيقة ${kind}`,
  documentsCount: 0,
  documentId: null,
  documentDate: null,
  status: null,
  signaturesCount: 0,
  signedCount: 0,
  done: false,
  canCreate: false,
  blockedReason: null,
  ...over,
});
const facts = (steps: object[], over: object = {}) =>
  ({
    visits: null,
    surveys: null,
    commencement: null,
    progress: { contract: {}, openFindings: 0, steps },
    ...over,
  }) as unknown as ContractFacts;
const source = (over: Partial<NextSource> = {}): NextSource => ({
  project: project(),
  contract: null,
  facts: null,
  can: CAN,
  page: 'project',
  ...over,
});
const tones = (over: Partial<NextSource>) =>
  chainNodes(source(over)).map((n) => `${n.key}:${n.tone}`);
const running = (over: Partial<NextSource>) =>
  chainNodes(source(over)).filter((n) => n.tone !== 'missing' && n.tone !== 'done');

describe('project chain', () => {
  it('waits for the bill first, then for the contract', () => {
    expect(tones({})).toEqual([
      'project:done',
      'boq:wait',
      'contract:missing',
      'certification:missing',
      'commencement:missing',
      'works:missing',
      'end:missing',
      'provisional:missing',
      'final:missing',
      'completion:missing',
    ]);
    expect(nextStep(source())).toMatchObject({
      title: 'استورد جدول الكميات',
      action: { link: '/supervision/projects/1', query: { tab: 'boq' } },
    });
    const listed = { project: project({ currentBoqId: 7, currentBoqVersion: 2 }) };
    expect(running(listed).map((n) => n.key)).toEqual(['contract']);
    expect(chainNodes(source(listed))[1].state).toBe('النسخة 2');
    expect(nextStep(source(listed)).action).toMatchObject({
      link: '/supervision/contracts/new',
      query: { project: '1' },
    });
  });

  it('says who does the step to a user who cannot', () => {
    const reader = nextStep(source({ project: project({ canImportBoq: false }) }));
    expect(reader.action).toBeUndefined();
    expect(reader.who).toContain('صلاحية استيراد جدول الكميات');
  });

  it('does not wait for a bill the contract went without', () => {
    const nodes = chainNodes(
      source({
        project: project({ contractsCount: 1, openContractsCount: 1 }),
        contract: contract(1),
      }),
    );
    expect(nodes[1]).toMatchObject({ tone: 'missing', state: 'بلا جدول' });
    expect(nodes[2].tone).toBe('wait');
  });

  it('moves one step with every status of the contract', () => {
    const p = project({ contractsCount: 1, openContractsCount: 1, currentBoqId: 7 });
    const at = (status: number) =>
      running({ project: p, contract: contract(status) }).map((n) => n.key);
    expect([1, 2, 3, 4, 5, 6].map(at)).toEqual([
      ['contract'],
      ['certification'],
      ['commencement'],
      ['works'],
      ['provisional'],
      ['final'],
    ]);
    const nodes = chainNodes(source({ project: p, contract: contract(4) }));
    expect(nodes.slice(2, 5).map((n) => n.state)).toEqual([
      '2026/12/12',
      '2026/12/14',
      '2026/12/16',
    ]);
  });

  it('counts visits and surveys inside the works step', () => {
    const nodes = chainNodes(
      source({ contract: contract(4), facts: facts([], { visits: 3, surveys: 2 }) }),
    );
    expect(nodes.find((n) => n.key === 'works')!.state).toBe('3 زيارات، محضرا حصر');
  });

  it('completes only after the contract settles and its guarantees are decided', () => {
    const c = contract(7);
    const done = (over: object) =>
      source({ project: project({ contractsCount: 1, ...over }), contract: c });
    const last = (s: NextSource) => chainNodes(s).at(-1)!.tone;
    expect(last(done({ openContractsCount: 1 }))).toBe('missing');
    expect(last(done({}))).toBe('wait');
    expect(nextStep(done({ openContractsCount: 1 })).title).toBe('انتهى أمر هذا العقد');
    expect(nextStep(done({ heldGuaranteesCount: 2 }))).toMatchObject({
      title: 'قرّر مصير الكفالات المحجوزة',
      action: { query: { tab: 'guarantees' } },
    });
    expect(nextStep(done({})).action).toEqual({ label: 'إكمال المشروع', run: 'complete' });
    expect(nextStep(done({ allowedStatuses: [] })).who).toContain('تغيير حالة المشروع');
    expect(nextStep(done({ status: 3 })).closed).toBe(true);
  });

  it('shows the tendering step for what went through it only', () => {
    const keys = (over: Partial<NextSource>) => chainNodes(source(over)).map((n) => n.key);
    expect(keys({ contract: contract(1) })).not.toContain('tender');
    expect(keys({ project: project() })).not.toContain('tender');
    const from = { contract: contract(1, { tenderId: 5, tenderNumber: 'TN-26-0005' }) };
    expect(chainNodes(source(from)).find((n) => n.key === 'tender')).toMatchObject({
      tone: 'done',
      state: 'TN-26-0005',
      link: '/supervision/tenders/5',
    });
    const open = {
      project: project({
        currentBoqId: 7,
        currentBoqVersion: 1,
        tendersCount: 2,
        openTendersCount: 1,
      }),
    };
    expect(running(open)).toMatchObject([{ key: 'tender', state: 'عملية واحدة' }]);
    expect(nextStep(source(open))).toMatchObject({
      title: 'تابع التعاقد حتى توقيع عقده',
      action: { query: { tab: 'tenders' } },
    });
  });

  it('starts with a tender request, and keeps the direct contract to who may not request', () => {
    const p = { currentBoqId: 7 };
    expect(nextStep(source({ project: project({ ...p, canAddTender: true }) })).action?.link).toBe(
      '/supervision/tenders/new',
    );
    expect(nextStep(source({ project: project(p) })).title).toBe('أضف عقد المقاول');
  });

  it('replaces a cancelled contract from its award, and closes no project with open tenders', () => {
    const p = project({ contractsCount: 1, tendersCount: 1, openTendersCount: 1 });
    const cancelled = contract(9, { tenderId: 5 });
    expect(nextStep(source({ project: p, contract: cancelled })).action?.link).toBe(
      '/supervision/tenders/5',
    );
    const settled = { project: p, contract: contract(7) };
    expect(nextStep(source(settled)).title).toBe('أنهِ عمليات التعاقد');
    expect(tones(settled).at(-1)).toBe('completion:missing');
  });

  it('stops a terminated or cancelled contract at the step it reached', () => {
    const terminated = contract(8, {
      contractDate: '2026-12-12',
      certifiedDate: '2026-12-14',
      commencementDate: '2026-12-16',
    });
    const p = project({ contractsCount: 1, currentBoqId: 7 });
    expect(tones({ project: p, contract: terminated }).slice(4, 7)).toEqual([
      'commencement:done',
      'works:bad',
      'end:missing',
    ]);
    const cancelled = { project: p, contract: contract(9, { contractDate: '2026-12-12' }) };
    expect(tones(cancelled).slice(2, 4)).toEqual(['contract:done', 'certification:off']);
    // عقد ملغى كأنه لم يكن: ينتظر المشروع بديله لا إكماله
    expect(tones(cancelled).at(-1)).toBe('completion:missing');
    expect(nextStep(source(cancelled)).title).toBe('أضف عقداً بديلاً');
  });

  it('follows the furthest open contract before the finished ones', () => {
    const ids = (statuses: number[]) =>
      leadingContract(statuses.map((s, i) => contract(s, { id: i })))?.status;
    expect(ids([7, 1, 4])).toBe(4);
    expect(ids([9, 8, 7])).toBe(7);
    expect(ids([9, 8])).toBe(8);
    expect(leadingContract([])).toBeNull();
  });

  it('keeps the contract on the way back to its project page', () => {
    const nodes = chainNodes(source({ contract: contract(4), page: 'contract' }));
    expect(nodes[1].query).toEqual({ tab: 'boq', contract: '4' });
    expect(nodes[3].query).toBeUndefined();
  });

  it('shows the contract steps without the project to who sees contracts only', () => {
    const only = {
      project: null,
      contract: contract(4),
      can: { ...CAN, viewProjects: false },
      page: 'contract' as const,
    };
    const nodes = chainNodes(source(only));
    expect(nodes[0].link).toBeNull();
    expect(nodes.at(-1)!.link).toBeNull();
    expect(nodes.find((n) => n.key === 'works')!.tone).toBe('wait');
  });

  it('counts the contracts of a project to who may not read them', () => {
    const hidden = {
      project: project({ contractsCount: 3, openContractsCount: 3 }),
      can: { ...CAN, viewContracts: false },
    };
    expect(running(hidden)).toMatchObject([{ key: 'contract', state: '3 عقود', link: null }]);
    expect(nextStep(source(hidden)).title).toBe('العمل الآن في عقود المشروع');
  });
});

describe('next step of a contract', () => {
  const on = (status: number, over: Partial<NextSource> = {}, c: object = {}) =>
    nextStep(
      source({
        project: project({ contractsCount: 1, openContractsCount: 1 }),
        contract: contract(status, c),
        page: 'contract',
        ...over,
      }),
    );

  it('signs and certifies in place on the contract page, and opens it from the project', () => {
    expect(on(1).action).toEqual({ label: 'تسجيل التوقيع', run: 'sign' });
    expect(on(2).action).toEqual({ label: 'تسجيل التصديق', run: 'certify' });
    expect(on(1, { page: 'project' }).action).toEqual({
      label: 'فتح العقد',
      link: '/supervision/contracts/4',
    });
    expect(on(1, {}, { canSign: false }).who).toContain('توقيع العقود');
  });

  it('asks for the commencement order, or for the rest of its draft', () => {
    expect(on(3).action).toMatchObject({ run: 'commence' });
    const draft = { id: 9, kind: 3, status: 1, signaturesCount: 0, signedCount: 0 };
    expect(on(3, { facts: facts([], { commencement: draft }) })).toMatchObject({
      title: 'أكمل أمر المباشرة',
      action: { link: '/supervision/documents/9' },
    });
    expect(on(3, { can: { ...CAN, createDocument: false } }).who).toContain('وثائق الإشراف');
  });

  it('keeps the works going until the end letter', () => {
    const letter = step(8, { canCreate: true });
    const followUp = { progressPercent: 40, daysLeft: 35, delayDays: 0 };
    const going = on(4, { facts: facts([letter]) }, { followUp });
    expect(going.title).toContain('تابع التنفيذ');
    expect(going.note).toContain('الإنجاز 40%، الباقي من المدة 35 يوماً');
    const full = on(
      4,
      { facts: facts([letter]) },
      { followUp: { ...followUp, progressPercent: 100 } },
    );
    expect(full).toMatchObject({ title: 'أضف وثيقة 8', action: { query: { tab: 'acceptance' } } });
    const started = facts([step(8, { documentsCount: 1, documentId: 5, status: 1 })]);
    expect(on(4, { facts: started }, { followUp }).title).toBe('أكمل وثيقة 8');
  });

  it('walks the acceptance papers in order, past what does not apply', () => {
    const papers = [
      step(8, { done: true, status: 3, documentsCount: 1 }),
      step(40, { done: true, status: 3, documentsCount: 1 }),
      step(41, { documentsCount: 1, documentId: 6, status: 2, signaturesCount: 5, signedCount: 2 }),
      step(43, { blockedReason: 'تلزمها محاضر حصر' }),
      step(45, { canCreate: true }),
      step(48, { blockedReason: 'لم يُستلم العقد مؤقتاً' }),
    ];
    expect(on(5, { facts: facts(papers) })).toMatchObject({
      title: 'وثيقة 41: بانتظار التواقيع',
      note: 'التواقيع 2 من 5، وتُؤرشف الوثيقة باكتمالها.',
      action: { link: '/supervision/quality-reports/6' },
    });
    papers[2] = step(41, { done: true, status: 3, documentsCount: 1 });
    expect(on(5, { facts: facts(papers) }).title).toBe('أضف وثيقة 45');
    papers[4] = step(45);
    expect(on(5, { facts: facts(papers) }).who).toContain('إضافة وثيقة 45');
  });

  it('waits for the closing record once it is out for signature, even with papers missing before it', () => {
    const record = { documentsCount: 1, documentId: 34, signaturesCount: 11, signedCount: 6 };
    const papers = (closing: object, survey: object = { canCreate: true }) =>
      facts([
        step(8, { done: true, status: 3, documentsCount: 1 }),
        step(40, { done: true, status: 3, documentsCount: 1 }),
        step(41, survey),
        step(45, { ...record, ...closing }),
      ]);
    const signing = papers({ status: 2 });
    expect(on(5, { facts: signing })).toMatchObject({
      title: 'وثيقة 45: بانتظار التواقيع',
      note: 'التواقيع 6 من 11، وتُؤرشف الوثيقة باكتمالها. وقبلها خطوات استلام لم تتم.',
      action: { link: '/supervision/acceptances/34' },
    });
    const wheel = chainNodes(source({ contract: contract(5), facts: signing }));
    expect(wheel.find((n) => n.key === 'provisional')!.state).toBe('محضره بانتظار التواقيع');
    // لا نقص قبلها، فلا تنبيه
    const whole = papers({ status: 2 }, { done: true, status: 3, documentsCount: 1 });
    expect(on(5, { facts: whole }).note).not.toContain('لم تتم');
    // مسودة المحضر أو رفضه لا يقدّمانه على ما قبله
    expect(on(5, { facts: papers({ status: 1 }) }).title).toBe('أضف وثيقة 41');
    expect(on(5, { facts: papers({ status: 4 }) }).title).toBe('أضف وثيقة 41');
  });

  it('settles a terminated contract before the project closes', () => {
    const p = project({ contractsCount: 1 });
    const ended = { commencementDate: '2026-12-16' };
    const papers = facts([
      step(41, { canCreate: true }),
      step(42, { canCreate: true }),
      step(43, { blockedReason: 'تلزمها محاضر حصر' }),
    ]);
    expect(on(8, { project: p, facts: papers }, ended)).toMatchObject({
      title: 'أضف وثيقة 42',
      note: 'لتصفية حساب العقد المفسوخ.',
    });
    // لا يُقال «حان الإكمال» قبل تصفيته
    const last = (f: ContractFacts | null) =>
      chainNodes(source({ project: p, contract: contract(8, ended), facts: f })).at(-1)!.tone;
    expect(last(papers)).toBe('missing');
    const settled = facts([42, 43].map((k) => step(k, { done: true, status: 3 })));
    expect(last(settled)).toBe('wait');
    expect(on(8, { project: p, facts: settled }, ended).title).toBe('أكمل المشروع');
  });
});
