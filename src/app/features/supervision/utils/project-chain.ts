import { formatDate } from '@angular/common';
import { StepNode, StepTone } from '@shared/ui/step-chain';
import {
  ContractStatus,
  DocumentKind,
  DocumentStatus,
  ProjectStatus,
  SupervisionAcceptanceProgress,
  SupervisionContract,
  SupervisionDocument,
  SupervisionProject,
} from '../data-access/supervision.models';
import { contractsAr, surveysAr, tendersAr, visitsAr } from './counts';
import { takesAcceptance } from './document-kinds';

/** ما تعرفه السلسلة عن العقد المختار من وثائقه؛ null = لا يراه المستخدم أو لم يصل */
export interface ContractFacts {
  visits: number | null;
  surveys: number | null;
  /** أمر المباشرة الذي لم يُؤرشف بعد، لعقد ينتظره */
  commencement: Pick<
    SupervisionDocument,
    'id' | 'kind' | 'status' | 'signaturesCount' | 'signedCount'
  > | null;
  progress: SupervisionAcceptanceProgress | null;
}

export interface ChainSource {
  /** null = المستخدم يرى العقد ولا يرى المشاريع */
  project: SupervisionProject | null;
  /** null = لا عقد بعد، أو لا يرى المستخدم العقود */
  contract: SupervisionContract | null;
  facts: ContractFacts | null;
  can: { viewProjects: boolean; viewContracts: boolean; viewBoqs: boolean; viewTenders: boolean };
}

const {
  Preparing,
  AwaitingCertification,
  AwaitingCommencement,
  Running,
  WorksEnded,
  ProvisionallyAccepted,
  FinallyAccepted,
  Terminated,
  Cancelled,
} = ContractStatus;

/** خطوات العقد المنجزة في كل حالة؛ التي بعدها هي الجارية */
const REACHED: Record<number, number> = {
  [Preparing]: 0,
  [AwaitingCertification]: 1,
  [AwaitingCommencement]: 2,
  [Running]: 3,
  [WorksEnded]: 5,
  [ProvisionallyAccepted]: 6,
  [FinallyAccepted]: 7,
};
const CONTRACT_STEPS: Pick<StepNode, 'key' | 'label' | 'icon'>[] = [
  { key: 'contract', label: 'العقد', icon: 'contract' },
  { key: 'certification', label: 'التصديق', icon: 'diwan' },
  { key: 'commencement', label: 'المباشرة', icon: 'start' },
  { key: 'works', label: 'التنفيذ', icon: 'works' },
  { key: 'end', label: 'انتهاء الأعمال', icon: 'finish' },
  { key: 'provisional', label: 'الاستلام المؤقت', icon: 'quality' },
  { key: 'final', label: 'الاستلام النهائي', icon: 'handover' },
];
/** تبويب صفحة العقد الذي فيه عمل كل خطوة */
const TABS: Record<string, string> = {
  commencement: 'documents',
  works: 'visits',
  end: 'acceptance',
  provisional: 'acceptance',
  final: 'acceptance',
};

const isStopped = (c: SupervisionContract) => c.status === Terminated || c.status === Cancelled;
/** انتهى أمر العقد بعد أن نُفّذ منه شيء، فلا يمنع إكمال المشروع؛ والملغى كأنه لم يكن */
export const isSettled = (c: SupervisionContract | null) =>
  !!c && (c.status === FinallyAccepted || c.status === Terminated);

/** عقد مفسوخ لم يُصفَّ حسابه: بقي حصره الفعلي أو مطابقة كشوفه */
export const owesSettlement = (c: SupervisionContract | null, facts: ContractFacts | null) =>
  c?.status === Terminated &&
  !!facts?.progress?.steps.some(
    (s) =>
      !s.done && (s.kind === DocumentKind.QuantitySurvey || s.kind === DocumentKind.PriceMatch),
  );

/** العقد الذي تتبعه السلسلة أولاً: أبعد العقود القائمة وصولاً، فإن انتهت كلها فالمستلم ثم المفسوخ ثم الملغى */
export function leadingContract(contracts: readonly SupervisionContract[]) {
  const rank = (c: SupervisionContract) =>
    c.status < FinallyAccepted ? 10 + c.status : 10 - c.status;
  return contracts.reduce<SupervisionContract | null>(
    (best, c) => (!best || rank(c) > rank(best) ? c : best),
    null,
  );
}

const day = (value: string | null | undefined) =>
  value ? formatDate(value, 'yyyy/MM/dd', 'en-US') : '';

/** عدد الخطوات المنجزة؛ العقد المفسوخ أو الملغى بقدر ما سُجّل من تواريخه */
function reachedBy(c: SupervisionContract) {
  if (!isStopped(c)) return REACHED[c.status] ?? 0;
  if (c.warrantyStart) return 6;
  if (c.actualEndDate) return 5;
  if (c.commencementDate) return 3;
  if (c.certifiedDate) return 2;
  return c.contractDate ? 1 : 0;
}

function contractNodes(c: SupervisionContract, facts: ContractFacts | null): StepNode[] {
  const reached = reachedBy(c);
  const minutes = (kind: number) =>
    day(facts?.progress?.steps.find((s) => s.kind === kind && s.done)?.documentDate);
  const awaited = (kind: number) =>
    facts?.progress?.steps.find((s) => s.kind === kind)?.status === DocumentStatus.PendingSignatures
      ? 'محضره بانتظار التواقيع'
      : 'بانتظار محضره';
  const field = [
    facts?.visits != null ? visitsAr(facts.visits) : '',
    facts?.surveys != null ? surveysAr(facts.surveys) : '',
  ].filter(Boolean);
  const done = [
    day(c.contractDate),
    day(c.certifiedDate),
    day(c.commencementDate),
    field.join('، '),
    day(c.actualEndDate),
    minutes(DocumentKind.ProvisionalAcceptance),
    minutes(DocumentKind.FinalAcceptance),
  ];
  const waiting = [
    c.statusName,
    'لم يُصدَّق بعد',
    'بانتظار أمرها',
    field.join('، ') || 'جارٍ',
    '',
    awaited(DocumentKind.ProvisionalAcceptance),
    awaited(DocumentKind.FinalAcceptance),
  ];
  return CONTRACT_STEPS.map((step, i): StepNode => {
    const tab = TABS[step.key];
    const node = {
      ...step,
      link: `/supervision/contracts/${c.id}`,
      ...(tab ? { query: { tab } } : {}),
    };
    if (i < reached) return { ...node, tone: 'done', state: done[i] };
    if (i > reached) return { ...node, tone: 'missing', state: '' };
    if (c.status === Terminated) return { ...node, tone: 'bad', state: c.statusName };
    if (c.status === Cancelled) return { ...node, tone: 'off', state: c.statusName };
    return { ...node, tone: 'wait', state: waiting[i] };
  });
}

/** بلا عقد مختار: لم يُضف بعد، أو للمشروع عقود لا يراها المستخدم */
function emptyContractNodes(project: SupervisionProject | null): StepNode[] {
  const count = project?.contractsCount ?? 0;
  const ready =
    project?.status === ProjectStatus.Running &&
    !!project.currentBoqId &&
    !project.openTendersCount;
  return CONTRACT_STEPS.map((step, i) => ({
    ...step,
    link: null,
    tone: i === 0 && (count || ready) ? 'wait' : 'missing',
    state: i > 0 ? '' : count ? contractsAr(count) : ready ? 'لم يُضف بعد' : '',
  }));
}

function boqNode({ project, contract, can }: ChainSource, link: string | null): StepNode {
  const node = { key: 'boq', label: 'جدول الكميات', icon: 'boq' as const };
  const version =
    project?.currentBoqVersion ?? contract?.items?.find((i) => i.boqVersion)?.boqVersion;
  const page = { link: can.viewBoqs ? link : null, query: { tab: 'boq' } };
  if (version) return { ...node, ...page, tone: 'done', state: `النسخة ${version}` };
  // لا يلزم العقد: يُقبل عقد بقيمة إجمالية بلا بنود
  const skipped = !project || !!project.contractsCount || project.status !== ProjectStatus.Running;
  return {
    ...node,
    ...page,
    tone: skipped ? 'missing' : 'wait',
    state: !project ? '' : skipped ? 'بلا جدول' : 'لم يُستورد بعد',
  };
}

/**
 * خطوة التعاقد: لعقد أُنشئ من ترسية، أو لمشروع بلا عقد له عمليات تعاقد. والعقد الذي أُضيف مباشرة لم يمرّ بها، فلا تظهر معه.
 */
function tenderNodes({ project, contract, can }: ChainSource, link: string | null): StepNode[] {
  const node = { key: 'tender', label: 'التعاقد', icon: 'request' as const };
  if (contract?.tenderId)
    return [
      {
        ...node,
        tone: 'done',
        state: contract.tenderNumber ?? '',
        link: can.viewTenders ? `/supervision/tenders/${contract.tenderId}` : null,
      },
    ];
  if (contract || !project?.tendersCount) return [];
  const open = project.openTendersCount;
  return [
    {
      ...node,
      tone: open ? 'wait' : 'off',
      state: open ? tendersAr(open) : 'لم تُثمر عقداً',
      link: can.viewTenders ? link : null,
      query: { tab: 'tenders' },
    },
  ];
}

function completionNode({ project, contract, facts }: ChainSource, link: string | null): StepNode {
  const node = {
    key: 'completion',
    label: 'إكمال المشروع',
    icon: 'building' as const,
    link,
    query: { tab: 'data' },
  };
  const status = project?.status ?? contract?.projectStatus;
  const state = (tone: StepTone, text: string): StepNode => ({ ...node, tone, state: text });
  if (status === ProjectStatus.Completed)
    return state('done', day(project?.statusChangedAt) || 'مكتمل');
  if (status === ProjectStatus.Cancelled) return state('off', 'ملغى');
  const busy = !!project && (project.openContractsCount || project.openTendersCount);
  if (!project || busy || !isSettled(contract)) return state('missing', '');
  if (owesSettlement(contract, facts)) return state('missing', '');
  return state('wait', project.heldGuaranteesCount ? 'ينتظر الكفالات' : 'حان وقته');
}

/**
 * خطوات مشروع الإشراف من فتحه إلى إكماله، وما بين جدول الكميات والإكمال منها يتبع عقداً واحداً وعملية تعاقده. الحالات من بيانات الخادم:
 * السلسلة تعرض الترتيب ولا تفرضه، وما يمنعه الخادم يقوله عند الحفظ.
 */
export function chainNodes(source: ChainSource): StepNode[] {
  const { project, contract, facts, can } = source;
  const projectId = project?.id ?? contract?.projectId;
  const link = can.viewProjects && projectId ? `/supervision/projects/${projectId}` : null;
  // العودة إلى صفحة المشروع تُبقي السلسلة على العقد نفسه
  const from: Record<string, string> = contract ? { contract: String(contract.id) } : {};
  const opening: StepNode = {
    key: 'project',
    label: 'فتح المشروع',
    icon: 'project',
    tone: 'done',
    state: day(project?.createdAt),
    link,
    query: { tab: 'data' },
  };
  const nodes = [
    opening,
    boqNode(source, link),
    ...tenderNodes(source, link),
    ...(contract ? contractNodes(contract, facts) : emptyContractNodes(project)),
    completionNode(source, link),
  ].map((n) => (n.link === link && link ? { ...n, query: { ...n.query, ...from } } : n));
  // عقد لم يُباشر لا تبويب استلام له
  return contract && !takesAcceptance(contract)
    ? nodes.map((n) => (n.query?.['tab'] === 'acceptance' ? { ...n, link: null } : n))
    : nodes;
}
