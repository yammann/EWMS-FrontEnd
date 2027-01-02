import { daysAr } from '@core/utils/arabic-count';
import { NextStepView, holder } from '../components/common/next-step-line';
import {
  ContractStatus,
  DocumentKind,
  DocumentStatus,
  ProjectStatus,
  SupervisionContract,
  SupervisionProject,
} from '../data-access/supervision.models';
import { AcceptanceStepView, acceptanceSteps } from './acceptance-steps';
import { contractsAr, guaranteesAr, tendersAr } from './counts';
import { documentLink, isProjectOpen } from './document-kinds';
import { ChainSource, ContractFacts, owesSettlement } from './project-chain';
import { percent } from './supervision-format';

/** ما تنفّذه الصفحة نفسها في نافذة، بلا انتقال */
export type ChainRun = 'sign' | 'certify' | 'commence' | 'complete';

type NextStep = NextStepView<ChainRun>;

export interface NextSource extends ChainSource {
  /** الصفحة التي تعرض السلسلة: عليها ما يُنفَّذ في نافذتها بلا انتقال */
  page: 'project' | 'contract';
  can: ChainSource['can'] & {
    createDocument: boolean;
    viewVisits: boolean;
    viewQuantities: boolean;
    viewGuarantees: boolean;
  };
}

const { Preparing, AwaitingCertification, AwaitingCommencement, Running, WorksEnded } =
  ContractStatus;
const { ProvisionallyAccepted, FinallyAccepted, Terminated } = ContractStatus;

/** حالات تتوقف خطوتها التالية على وثائق العقد أو على بقية المشروع، فتنتظر وصولها؛ والتوقيع والتصديق يكفيهما العقد */
const NEEDS_FACTS: readonly number[] = [
  AwaitingCommencement,
  Running,
  WorksEnded,
  ProvisionallyAccepted,
  FinallyAccepted,
  Terminated,
  ContractStatus.Cancelled,
];
export const needsFacts = (c: SupervisionContract | null) => !!c && NEEDS_FACTS.includes(c.status);

const contractPage = (c: SupervisionContract, tab?: string) => ({
  link: `/supervision/contracts/${c.id}`,
  ...(tab ? { query: { tab } } : {}),
});
const projectPage = (p: SupervisionProject, tab: string) => ({
  link: `/supervision/projects/${p.id}`,
  query: { tab },
});

/** وثيقة بدأت ولم تُؤرشف: ماذا بقي عليها */
function unfinished(
  name: string,
  doc: {
    id: number | null;
    kind: number;
    status: number;
    signaturesCount: number;
    signedCount: number;
  },
): NextStep {
  const action = doc.id
    ? {
        label: 'فتح الوثيقة',
        link: documentLink({ id: doc.id, kind: doc.kind }).join('/'),
      }
    : undefined;
  if (doc.status === DocumentStatus.PendingSignatures)
    return {
      title: `${name}: بانتظار التواقيع`,
      note: `التواقيع ${doc.signedCount} من ${doc.signaturesCount}، وتُؤرشف الوثيقة باكتمالها.`,
      action,
    };
  if (doc.status === DocumentStatus.Rejected)
    return {
      title: `${name}: رُفض توقيعها`,
      note: 'تُعدَّل بحسب سبب الرفض، ثم تُرسل للتوقيع من جديد.',
      action,
    };
  return { title: `أكمل ${name}`, note: 'مسودة لم تُؤرشف بعد، فلا أثر لها على العقد.', action };
}

/**
 * أول خطوة استلام لم تتم من بين خطوتين (الأخيرة داخلة)، وما لا يمكن الآن يُتخطى. فإن أُرسلت الوثيقة الخاتمة للتوقيع
 * فهي المنتظَرة: باكتمال تواقيعها تُطوى المرحلة ولو نقصت وثيقة قبلها، والخادم ينبّه إلى النقص ولا يمنع.
 */
function acceptanceStep(
  c: SupervisionContract,
  facts: ContractFacts | null,
  after: number | null,
  target: number,
  note: string,
): NextStep | null {
  if (!facts?.progress) return null;
  const all = acceptanceSteps(facts.progress);
  const at = (kind: number | null) => all.findIndex((v) => v.step.kind === kind);
  const range = all.slice(at(after) + 1, at(target) + 1).filter((v) => v.state !== 'done');
  const due = range.find((v) => v.step.documentsCount || !v.blocked);
  const last = range.at(-1);
  const closing =
    last?.step.kind === target && last.step.status === DocumentStatus.PendingSignatures;
  const view: AcceptanceStepView | undefined = closing ? last : (due ?? last);
  if (!view) return null;
  const { step } = view;
  if (step.status !== null) {
    const waiting = unfinished(step.kindName, {
      id: step.documentId,
      kind: step.kind,
      status: step.status,
      signaturesCount: step.signaturesCount,
      signedCount: step.signedCount,
    });
    return closing && due !== last
      ? { ...waiting, note: `${waiting.note} وقبلها خطوات استلام لم تتم.` }
      : waiting;
  }
  if (view.blocked) return { title: step.kindName, note: `${view.blocked}.` };
  return {
    title: `أضف ${step.kindName}`,
    note,
    ...(view.canAdd
      ? { action: { label: 'خطوات الاستلام', ...contractPage(c, 'acceptance') } }
      : { who: holder(`إضافة ${step.kindName}`) }),
  };
}

function runningStep(c: SupervisionContract, { facts, can }: NextSource): NextStep {
  const letter = facts?.progress?.steps.find((s) => s.kind === DocumentKind.EndOfWorks);
  const complete = (c.followUp.progressPercent ?? 0) >= 100;
  if (letter?.documentsCount || complete) {
    const step = acceptanceStep(
      c,
      facts,
      null,
      DocumentKind.EndOfWorks,
      'بلغ الإنجاز 100%. بأرشفة الكتاب تتوقف مدة العقد ويبدأ الاستلام المؤقت.',
    );
    if (step) return step;
  }
  const { progressPercent, daysLeft, delayDays } = c.followUp;
  const pace = [
    progressPercent !== null ? `الإنجاز ${percent(progressPercent)}` : '',
    delayDays ? `التأخير ${daysAr(delayDays)}` : '',
    daysLeft !== null ? `الباقي من المدة ${daysAr(daysLeft)}` : '',
  ].filter(Boolean);
  return {
    title: 'تابع التنفيذ بالزيارات ومحاضر الحصر',
    note: `${pace.length ? `${pace.join('، ')}. ` : ''}تنتهي هذه الخطوة بأرشفة كتاب انتهاء الأعمال.`,
    action: can.viewVisits
      ? { label: 'الزيارات', ...contractPage(c, 'visits') }
      : can.viewQuantities
        ? { label: 'محاضر الحصر', ...contractPage(c, 'quantities') }
        : undefined,
  };
}

function commencementStep(c: SupervisionContract, { facts, can, page }: NextSource): NextStep {
  const doc = facts?.commencement;
  if (doc) return unfinished('أمر المباشرة', doc);
  const allowed = can.createDocument && isProjectOpen(c.projectStatus);
  return {
    title: 'أضف أمر المباشرة',
    note: 'تُرفع صورته الموقّعة ويُؤرشف، فتبدأ مدة العقد من تاريخه.',
    ...(allowed
      ? {
          action:
            page === 'contract'
              ? { label: 'إضافة أمر المباشرة', run: 'commence' }
              : { label: 'وثائق العقد', ...contractPage(c, 'documents') },
        }
      : { who: holder('إضافة وثائق الإشراف') }),
  };
}

/** العقد انتهى أمره: بقية عقود المشروع، ثم كفالاته، ثم إكماله */
function closingStep(source: NextSource): NextStep {
  const { project: p, contract: c, can, page } = source;
  if (!p) return { title: 'انتهى أمر العقد', note: 'يُكمل المشروع من صفحته.', closed: true };
  if (p.openContractsCount)
    return {
      title: 'انتهى أمر هذا العقد',
      note: `يُكمل المشروع بعد انتهاء بقية عقوده: ${contractsAr(p.openContractsCount)}.`,
      ...(page === 'contract'
        ? { action: { label: 'عقود المشروع', ...projectPage(p, 'contracts') } }
        : {}),
    };
  if (p.openTendersCount)
    return {
      title: 'أنهِ عمليات التعاقد',
      note: `في المشروع ${tendersAr(p.openTendersCount)} لم ينتهِ أمرها، ولا يُكمل قبلها.`,
      ...(can.viewTenders
        ? { action: { label: 'التعاقد', ...projectPage(p, 'tenders') } }
        : { who: holder('عرض عمليات التعاقد') }),
    };
  if (p.heldGuaranteesCount)
    return {
      title: 'قرّر مصير الكفالات المحجوزة',
      note: `في المشروع ${guaranteesAr(p.heldGuaranteesCount)}: يُفرج عنها أو تُصادر قبل إكماله.`,
      ...(can.viewGuarantees
        ? { action: { label: 'الكفالات', ...projectPage(p, 'guarantees') } }
        : { who: holder('البتّ في الكفالات') }),
    };
  // عقوده كلها ملغاة: لا يُكمَل مشروع لم يُنفَّذ فيه عقد
  if (p.executedContractsCount === 0)
    return newContract(
      p,
      'أضف عقداً للمشروع',
      'لا يُكمَل المشروع قبل استلام عقد نهائياً أو فسخه. وإن لم يُنفَّذ فيه عقد فيُلغى.',
    );
  if (p.status === ProjectStatus.Suspended)
    return { title: 'المشروع معلّق', note: 'يُستأنف أولاً، ثم يُكمل.' };
  return {
    title: 'أكمل المشروع',
    note:
      c?.status === Terminated
        ? 'انتهت عقوده وكفالاته. وإن بقي عمل بعد الفسخ فأضف له عقداً جديداً قبل إكماله.'
        : 'انتهت عقوده وكفالاته، فيُقفل بعد إكماله.',
    ...(!p.allowedStatuses.includes(ProjectStatus.Completed)
      ? { who: holder('تغيير حالة المشروع') }
      : page === 'project'
        ? { action: { label: 'إكمال المشروع', run: 'complete' } }
        : { action: { label: 'صفحة المشروع', ...projectPage(p, 'data') } }),
  };
}

function contractStep(c: SupervisionContract, source: NextSource): NextStep {
  const { facts, page } = source;
  const here = page === 'contract';
  switch (c.status) {
    case Preparing:
      return {
        title: 'سجّل توقيع العقد',
        note: unpricedItems(c)
          ? `فيه بنود بسعر صفر: ${unpricedItems(c)}. أكمل أسعارها قبل التوقيع، فلا تُعدَّل بعده.`
          : 'برقمه الرسمي وتاريخه، بعد اكتمال بياناته وبنوده. لا تُعدَّل البنود بعد التوقيع.',
        ...(c.canSign
          ? {
              action: here
                ? { label: 'تسجيل التوقيع', run: 'sign' }
                : { label: 'فتح العقد', ...contractPage(c) },
            }
          : { who: holder('توقيع العقود وتصديقها') }),
      };
    case AwaitingCertification:
      return {
        title: 'سجّل تصديق العقد',
        note: 'بتاريخ تصديقه من الجهة المخوّلة، وبعده يصدر أمر المباشرة.',
        ...(c.canCertify
          ? {
              action: here
                ? { label: 'تسجيل التصديق', run: 'certify' }
                : { label: 'فتح العقد', ...contractPage(c) },
            }
          : { who: holder('توقيع العقود وتصديقها') }),
      };
    case AwaitingCommencement:
      return commencementStep(c, source);
    case Running:
      return runningStep(c, source);
    case WorksEnded:
      return (
        acceptanceStep(
          c,
          facts,
          DocumentKind.EndOfWorks,
          DocumentKind.ProvisionalAcceptance,
          'من وثائق الاستلام المؤقت، ويُختم بمحضره فيبدأ الضمان.',
        ) ?? {
          title: 'أكمل وثائق الاستلام المؤقت',
          note: 'من قرار اللجنة إلى المحضر، وبه يبدأ الضمان.',
        }
      );
    case ProvisionallyAccepted:
      return (
        acceptanceStep(
          c,
          facts,
          DocumentKind.ProvisionalAcceptance,
          DocumentKind.FinalAcceptance,
          c.warrantyEnd ? 'العقد في مدة الضمان، ويُختم بمحضر الاستلام النهائي بعدها.' : '',
        ) ?? {
          title: 'أكمل وثائق الاستلام النهائي',
          note: 'قرار اللجنة ثم المحضر، بعد انتهاء الضمان.',
        }
      );
    case Terminated: {
      const settling = owesSettlement(c, facts)
        ? acceptanceStep(
            c,
            facts,
            DocumentKind.QualityReport,
            DocumentKind.PriceMatch,
            'لتصفية حساب العقد المفسوخ.',
          )
        : null;
      return settling ?? closingStep(source);
    }
    default:
      return closingStep(source);
  }
}

/** بنود دخلت من ترسية بسعر إجمالي، أو كُتبت بلا سعر (في تفاصيل العقد وحدها) */
export const unpricedItems = (c: Pick<SupervisionContract, 'items'>) =>
  c.items?.filter((i) => !i.unitPrice).length ?? 0;

const newContract = (p: SupervisionProject, title: string, note: string): NextStep => ({
  title,
  note,
  ...(p.canAddContract
    ? {
        action: {
          label: 'عقد جديد',
          link: '/supervision/contracts/new',
          query: { project: String(p.id) },
        },
      }
    : { who: holder('إضافة العقود') }),
});

/** لا عقد مختار: جدول الكميات، ثم التعاقد أو العقد المباشر */
function firstContractStep(p: SupervisionProject, { can }: NextSource): NextStep {
  if (p.contractsCount && !can.viewContracts)
    return {
      title: 'العمل الآن في عقود المشروع',
      note: `فيه ${contractsAr(p.contractsCount)}، ويتابع خطواتها من يملك صلاحية عرض العقود.`,
    };
  if (p.openTendersCount)
    return {
      title: 'تابع التعاقد حتى توقيع عقده',
      note: `في المشروع ${tendersAr(p.openTendersCount)} قائمة، ومن ترسيتها يُنشأ العقد.`,
      ...(can.viewTenders
        ? { action: { label: 'التعاقد', ...projectPage(p, 'tenders') } }
        : { who: holder('عرض عمليات التعاقد') }),
    };
  if (!p.currentBoqId)
    return {
      title: 'استورد جدول الكميات',
      note: 'من ملف Excel أو بإدخال البنود، وعليه تُبنى بنود العقود. ويُقبل عقد بقيمة إجمالية بلا جدول.',
      ...(p.canImportBoq && can.viewBoqs
        ? { action: { label: 'جدول الكميات', ...projectPage(p, 'boq') } }
        : { who: holder('استيراد جدول الكميات') }),
    };
  if (p.canAddTender)
    return {
      title: 'ابدأ التعاقد',
      note: 'بطلب تعاقد يُدار إعلانه وعروضه وترسيته هنا. وما تم التعاقد عليه خارج النظام يُضاف عقده مباشرة من تبويب «العقود».',
      action: {
        label: 'طلب تعاقد',
        link: '/supervision/tenders/new',
        query: { project: String(p.id) },
      },
    };
  return newContract(p, 'أضف عقد المقاول', 'بنوده من جدول الكميات، والمقاول من سجل المقاولين.');
}

/** ما الذي ينتظره المشروع الآن: ما هو، ومن ينفّذه، وزرّه أو سبب توقفه */
export function nextStep(source: NextSource): NextStep {
  const { project: p, contract: c } = source;
  const status = p?.status ?? c?.projectStatus;
  if (status === ProjectStatus.Completed)
    return {
      title: 'اكتمل المشروع',
      note: 'لا خطوة بعدها. يُعاد فتحه بسبب إن لزم عمل فيه.',
      closed: true,
    };
  if (status === ProjectStatus.Cancelled)
    return {
      title: 'أُلغي المشروع',
      note: 'لا خطوة بعدها. يُعاد فتحه بسبب إن استُؤنف العمل.',
      closed: true,
    };
  if (!c) return p ? firstContractStep(p, source) : { title: '', note: '' };
  if (c.status === ContractStatus.Cancelled && c.tenderId && p?.openTendersCount)
    return {
      title: 'أنشئ عقداً بديلاً من الترسية',
      note: 'أُلغي هذا العقد، وعادت عمليته مرساة: يُنشأ منها عقد جديد، أو يُسجَّل انسحاب الفائز.',
      ...(source.can.viewTenders
        ? { action: { label: 'فتح العملية', link: `/supervision/tenders/${c.tenderId}` } }
        : { who: holder('عرض عمليات التعاقد') }),
    };
  if (c.status === ContractStatus.Cancelled && p && !p.openContractsCount)
    return newContract(
      p,
      'أضف عقداً بديلاً',
      'أُلغي هذا العقد، وعادت كميات بنوده إلى المتبقي في جدول الكميات.',
    );
  return c.status === FinallyAccepted ? closingStep(source) : contractStep(c, source);
}
