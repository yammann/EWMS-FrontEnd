import {
  DIWAN_STAGES,
  DOCUMENT_STATUSES,
  PROJECT_STATUSES,
  StudyChain,
  StudyDiwanStage,
  StudyDocumentKind,
  StudyProjectStatus,
  StudyQualityPhase,
} from '../data-access/studies.models';
import { isReopened } from './project-steps';

/*
 * خطوات سلسلة الدراسة (منطق صرف، بلا عرض): الطلب ← التكليف ← الرد ← معاملة الديوان ← أمر البدء ← المشروع، ثم خطوات
 * المشروع الإلزامية (ضبط الجودة، الجدول الزمني لتنفيذ المشروع، الطباعة والأرشفة، تأكيد التسليم).
 * يعرضها StudyChainView (components/chain/study-chain.ts) على العجلة المشتركة app-step-chain.
 */

/**
 * صفحة تُعرض فيها السلسلة: مستند، أو المشروع (وتبويب الجدول الزمني لتنفيذ المشروع فيه = schedule)، أو معاملة الديوان،
 * أو صفحتا الطباعة والأرشفة وتسليم المشروع
 */
export type StudyChainPage =
  StudyDocumentKind | 'project' | 'schedule' | 'diwan' | 'archive' | 'handover';

export interface ChainStep {
  key: StudyChainPage | 'quality' | 'schedule';
  label: string;
  number: string | null;
  status: number | null;
  statusName: string;
  link: string | null;
  /** معاملات الرابط: تبويب الجدول الزمني لتنفيذ المشروع في صفحة المشروع */
  query?: Record<string, string>;
  /** خطوة من خطوات المشروع بعده (الجودة، المخطط، الطباعة، التسليم): لا نص تحتها ما لم يبلغها المشروع */
  projectStep?: true;
}

/** حالة المشروع بألوان حالات المستند: جارٍ/معلّق = بانتظار، مكتمل = معتمد، ملغى = ملغى */
const PROJECT_TONE: Record<number, number> = { 1: 2, 2: 2, 3: 3, 4: 5 };
/** شكل خطوة الديوان من مرحلتها: موافقة منجزة، رفض مرفوضة، ملغاة، وما سواها جارية */
const DIWAN_TONE: Partial<Record<StudyDiwanStage, number>> = { 4: 3, 5: 4, 9: 5 };
const docStatusName = (s: number | null) =>
  DOCUMENT_STATUSES.find((x) => x.value === s)?.label ?? '';
const projectStatusName = (s: number | null) =>
  PROJECT_STATUSES.find((x) => x.value === s)?.label ?? '';

/**
 * عقدة ضبط الجودة بعد المشروع (من السلسلة: projectQualityPhase): خطوة واحدة يقسّمها قسم الجودة إلى مراحل ومهام
 * (الإنجاز تُظهره حالة عقدة المشروع). لم تبدأ = متقطعة، عند الجودة = جارية (واعتمدته وينتظر توقيع رئيس الفرع = جارية
 * «بانتظار رئيس الفرع»)، معتمدة = منجزة، وأُعيد إلى الأقسام = مرفوضة
 * حتى يُحال من جديد.
 */
function qualityStep(
  projectId: number,
  phase: StudyQualityPhase,
  returned: boolean,
  awaitingBranchHead = false,
): ChainStep {
  const [status, statusName]: [number | null, string] =
    phase >= StudyQualityPhase.QualityApproved
      ? [3, 'اعتمده ضبط الجودة']
      : phase === StudyQualityPhase.QualityControl
        ? awaitingBranchHead
          ? [2, 'بانتظار رئيس الفرع']
          : [2, 'عند ضبط الجودة']
        : returned
          ? [4, 'أُعيد إلى الأقسام']
          : [null, ''];
  // مراحل الجودة ومهامها في «المراحل والمهام» بصفحة المشروع
  return {
    key: 'quality',
    label: 'ضبط الجودة',
    number: null,
    status,
    statusName,
    link: `/studies/projects/${projectId}`,
    projectStep: true,
  };
}

/**
 * عقدة الجدول الزمني لتنفيذ المشروع بعد ضبط الجودة (خطوة إلزامية للتخطيط وإدارة المشاريع)، واعتماده بالتواقيع إجراء داخلها لا عقدة
 * منفصلة (قرار المستخدم 2026-12-10): لم يحن وقتها = متقطعة، اعتمدت الجودة (الخطوة 3) = جارية «بانتظار الرفع»، أُكّد الرفع
 * (الخطوة 4) بلا اكتمال التواقيع = جارية «قيد التوقيع»، اكتملت (projectScheduleApproved) أو الخطوة 5 = منجزة «اعتُمد الجدول».
 * رفض أحد الموقّعين يعيد المشروع إلى الخطوة 3، والإعادة من الجودة أو رفض تسليم قديم يعيدانها متقطعة.
 */
function scheduleStep(projectId: number, phase: StudyQualityPhase, approved: boolean): ChainStep {
  const [status, statusName]: [number | null, string] =
    phase === StudyQualityPhase.Archived ||
    (phase === StudyQualityPhase.ScheduleUploaded && approved)
      ? [3, 'اعتُمد الجدول']
      : phase === StudyQualityPhase.ScheduleUploaded
        ? [2, 'قيد التوقيع']
        : phase === StudyQualityPhase.QualityApproved
          ? [2, 'بانتظار الرفع']
          : [null, ''];
  return {
    key: 'schedule',
    label: 'الجدول الزمني لتنفيذ المشروع',
    number: null,
    status,
    statusName,
    link: `/studies/projects/${projectId}`,
    query: { tab: 'schedule' },
    projectStep: true,
  };
}

/**
 * عقدة الطباعة والأرشفة (2026-12-05): مكتب الطباعة يطبع المخططات بعد اكتمال تواقيع الجدول الزمني لتنفيذ المشروع ثم يؤكد. الخطوة 4 بعد
 * الاكتمال = جارية «بانتظار الطباعة»، 5 = منجزة، وقبلهما متقطعة. لها صفحة (روابطها من الخطوة 4).
 */
function archiveStep(
  projectId: number,
  phase: StudyQualityPhase,
  scheduleApproved: boolean,
): ChainStep {
  const [status, statusName]: [number | null, string] =
    phase === StudyQualityPhase.Archived
      ? [3, 'طُبعت وأُرشفت']
      : phase === StudyQualityPhase.ScheduleUploaded && scheduleApproved
        ? [2, 'بانتظار الطباعة']
        : [null, ''];
  return {
    key: 'archive',
    label: 'الطباعة والأرشفة',
    number: null,
    status,
    statusName,
    link: `/studies/projects/${projectId}/archive`,
    projectStep: true,
  };
}

/**
 * عقدة «تأكيد التسليم» (2026-12-10: تأكيد واحد من الديوان أو التنسيق والارتباط بدل التواقيع، بلا رفض). الخطوة 5 والمشروع
 * مكتمل = منجزة «سُلِّم»، الخطوة 5 والمشروع جارٍ = جارية «بانتظار التأكيد»، ملغى = مقفلة، وقبلها متقطعة.
 */
function handoverStep(
  projectId: number,
  phase: StudyQualityPhase,
  projectStatus: StudyProjectStatus | null,
): ChainStep {
  const archived = phase === StudyQualityPhase.Archived;
  const [status, statusName]: [number | null, string] = !archived
    ? [null, '']
    : projectStatus === StudyProjectStatus.Completed
      ? [3, 'سُلِّم']
      : projectStatus === StudyProjectStatus.Cancelled
        ? [5, 'أُلغي المشروع']
        : [2, 'بانتظار التأكيد'];
  return {
    key: 'handover',
    label: 'تأكيد التسليم',
    number: null,
    status,
    statusName,
    link: `/studies/projects/${projectId}/handover`,
    projectStep: true,
  };
}

/** الخطوات بترتيبها لسلسلة الدراسة؛ responseNumber رقم الرد إن عُرف (وإلا يظهر اسم الخطوة) */
export function chainSteps(c: StudyChain, responseNumber: string | null): ChainStep[] {
  const stage = c.diwanStage,
    reopened = isReopened({ version: c.projectVersion ?? 1 });
  // خطوة ثابتة بعد الرد؛ الأوامر الأقدم من معاملات الديوان بلا معاملة فلا تظهر لها
  const diwan: ChainStep[] =
    c.diwanId || !c.startOrderId
      ? [
          {
            key: 'diwan',
            label: 'معاملة الديوان',
            number: c.diwanNumber ?? null,
            status: stage ? (DIWAN_TONE[stage] ?? 2) : null,
            statusName: stage ? DIWAN_STAGES[stage] : '',
            link: c.diwanId ? `/studies/diwan/${c.diwanId}` : null,
          },
        ]
      : [];
  const all: ChainStep[] = [
    {
      key: 'requests',
      label: 'طلب تجهيز الدراسة',
      number: c.requestNumber,
      status: c.requestStatus,
      statusName: docStatusName(c.requestStatus),
      link: `/studies/requests/${c.requestId}`,
    },
    {
      key: 'assignments',
      label: 'التكليف الداخلي',
      number: c.assignmentNumber,
      status: c.assignmentStatus,
      statusName: docStatusName(c.assignmentStatus),
      link: c.assignmentId ? `/studies/assignments/${c.assignmentId}` : null,
    },
    {
      key: 'responses',
      label: 'إشعار الرد',
      number: c.responseId ? (responseNumber ?? 'إشعار الرد') : null,
      status: c.responseStatus,
      statusName: docStatusName(c.responseStatus),
      link: c.responseId ? `/studies/responses/${c.responseId}` : null,
    },
    ...diwan,
    {
      key: 'startOrders',
      label: 'أمر البدء',
      number: c.startOrderNumber,
      status: c.startOrderStatus,
      statusName: docStatusName(c.startOrderStatus),
      link: c.startOrderId ? `/studies/start-orders/${c.startOrderId}` : null,
    },
    {
      key: 'project',
      label: reopened ? `المشروع V${c.projectVersion}` : 'المشروع',
      number: c.projectCode,
      status: c.projectStatus ? PROJECT_TONE[c.projectStatus] : null,
      statusName: projectStatusName(c.projectStatus),
      link: c.projectId ? `/studies/projects/${c.projectId}` : null,
    },
  ];
  // خطوات المشروع الإلزامية بعده متى وُجد (خادم أقدم لا يرسل الخطوة: لا عقد):
  // الجودة ← المخطط (رفعه واعتماده بالتواقيع) ← الطباعة والأرشفة ← تأكيد التسليم. ومشروع أُعيد فتحه (V2…) يكتمل بتوقيع رئيس
  // الفرع على اعتماد الجودة، فلا تُعرض بعدها خطوات منتظرة (وما تم منها في الإصدار الأول في صفحة المشروع)
  if (c.projectId && c.projectQualityPhase) {
    const phase = c.projectQualityPhase,
      approved = !!c.projectScheduleApproved;
    all.push(
      qualityStep(
        c.projectId,
        phase,
        !!c.projectQualityReturned,
        !!c.projectQualityAwaitingBranchHead,
      ),
    );
    if (!reopened)
      all.push(
        scheduleStep(c.projectId, phase, approved),
        archiveStep(c.projectId, phase, approved),
        handoverStep(c.projectId, phase, c.projectStatus),
      );
  }
  // الفرع الجغرافي بالسلسلة كاملة (2026-11-29)؛ مشروع إحالة مباشرة قديم بلا تكليف: الطلب ثم المشروع ثم خطواته
  return c.track === 2 && c.projectId && !c.assignmentId
    ? all.filter((s) => !['assignments', 'responses', 'diwan', 'startOrders'].includes(s.key))
    : all;
}
