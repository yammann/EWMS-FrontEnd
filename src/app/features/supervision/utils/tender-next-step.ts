import { formatDate } from '@angular/common';
import { NextStepView, holder } from '../components/common/next-step-line';
import { dayText, localDateInput } from '@core/utils/format';
import {
  BidStatus,
  DocumentKind,
  DocumentStatus,
  SupervisionTender,
  SupervisionTenderPaper,
  TenderPath,
  TenderPhase,
  TenderStatus,
} from '../data-access/supervision.models';
import { bidsAr } from './counts';
import { documentLink } from './document-kinds';
import { PHASE_NAMES, archivedSession, finalist, sessionPaper } from './tender-steps';

/** ما تنفّذه صفحة العملية نفسها: مباشرة أو في نافذة */
export type TenderRun =
  | 'approve'
  | 'announce'
  | 'extend'
  | 'receive'
  | 'open'
  | 'session'
  | 'financial'
  | 'award'
  | 'notice'
  | 'contract'
  | 'Fail'
  | 'retender';
type Step = NextStepView<TenderRun>;

const time = (value: string | null) =>
  value ? formatDate(value, 'yyyy/MM/dd HH:mm', 'en-US') : '';

function draftStep(t: SupervisionTender): Step {
  if (t.approvalProblem)
    return {
      title: 'أكمل الطلب',
      note: `لا يُعتمد بعد: ${t.approvalProblem}.`,
      ...(t.canEdit
        ? { action: { label: 'تعديل الطلب', link: `/supervision/tenders/${t.id}/edit` } }
        : { who: holder('تعديل طلبات التعاقد') }),
    };
  return {
    title: 'اعتمد الطلب',
    note: 'اكتملت بياناته. لا يُعدَّل بعد اعتماده إلا بإعادته إلى مسودة.',
    ...(t.canApprove
      ? { action: { label: 'اعتماد الطلب', run: 'approve' } }
      : { who: holder('اعتماد طلبات التعاقد') }),
  };
}

function receivingStep(t: SupervisionTender, now: Date): Step {
  if (t.closesAt && now < new Date(t.closesAt))
    return {
      title: `استلام العروض حتى ${time(t.closesAt)}`,
      note: `المسجَّل ${bidsAr(t.bidsCount)}. تُفتح بعد انتهاء التقديم.`,
      ...(t.canReceiveBids
        ? { action: { label: 'تسجيل عرض', run: 'receive' } }
        : { who: holder('تسجيل العروض') }),
    };
  if (!t.bidsCount)
    return {
      title: 'انتهى التقديم بلا عروض',
      note: 'ما استُلم خلال المدة يُسجَّل في سجل العروض. وإلا يُمدَّد التقديم، أو يُعلن فشل العملية بسبب.',
      ...(t.canExtend
        ? { action: { label: 'تمديد التقديم', run: 'extend' } }
        : { who: holder('الإعلان عن عمليات التعاقد') }),
    };
  return {
    title: 'ابدأ فتح العروض',
    note: `انتهى التقديم في ${time(t.closesAt)}، والمسجَّل ${bidsAr(t.bidsCount)}. لا يُسجَّل عرض بعد بدء الفتح.`,
    ...(t.canStartOpening
      ? { action: { label: 'بدء فتح العروض', run: 'open' } }
      : { who: holder('تقييم العروض') }),
  };
}

/** وثيقة كُتبت ولم تُؤرشف بعد: ما ينقصها في صفحتها */
function paperStep(paper: SupervisionTenderPaper, name: string): Step {
  const [link, id] = documentLink({ id: paper.documentId, kind: paper.kind });
  const signing = paper.status === DocumentStatus.PendingSignatures;
  return {
    title: signing ? `${name} بانتظار التواقيع` : `أكمل ${name} وأرسله للتوقيع`,
    note: signing
      ? `${paper.number}: تنتقل العملية بعد آخر توقيع.`
      : `${paper.number}: ${paper.statusName}.`,
    action: { label: 'فتح الوثيقة', link: `${link}/${id}` },
  };
}

/** جلسة الوثائق أو الفني: تُقيَّم عروضها، ثم يُكتب محضرها ويُوقَّع */
function sessionStep(t: SupervisionTender, phase: number, waiting: number): Step {
  const left = t.bids.filter((b) => b.status === waiting);
  if (left.length) {
    const next = left.find((b) => b.canEvaluateDocuments || b.canEvaluateTechnical);
    return {
      title: phase === TenderPhase.Documents ? 'قيّم وثائق العروض' : 'قيّم المغلفات الفنية',
      note: `بقي ${bidsAr(left.length)} بلا تقييم.`,
      ...(next
        ? {
            action: {
              label: `تقييم العرض رقم ${next.sequence}`,
              link: `/supervision/bids/${next.id}/evaluate`,
            },
          }
        : { who: holder('تقييم العروض') }),
    };
  }
  return paperOrSession(
    t,
    phase,
    t.validBidsCount
      ? `قُيّمت العروض، وينافس منها ${bidsAr(t.validBidsCount)}.`
      : 'لم يبقَ عرض ينافس. يُوقَّع المحضر، ثم يُعلن فشل العملية بسبب.',
  );
}

/** محضر المرحلة: يُكتب، ثم يُكمَل ويُوقَّع من صفحته */
function paperOrSession(t: SupervisionTender, phase: number, note: string): Step {
  const name = PHASE_NAMES[phase];
  const paper = sessionPaper(t, phase);
  if (paper) return paperStep(paper, `محضر جلسة ${name}`);
  return {
    title: `اكتب محضر جلسة ${name}`,
    note,
    ...(t.canAddSession === phase
      ? { action: { label: `محضر جلسة ${name}`, run: 'session' } }
      : { who: holder('إضافة محاضر الفض') }),
  };
}

/** الجلسة المالية: أسعار من وصل إليها، ثم محضرها بتوصية اللجنة */
function financialStep(t: SupervisionTender): Step {
  const left = t.bids.filter((b) => b.price === null && b.status === finalist(t.path));
  if (left.length) {
    const next = left.find((b) => b.canEnterPrice);
    return {
      title: 'أدخل أسعار العروض',
      note: `بقي ${bidsAr(left.length)} بلا سعر.`,
      ...(next
        ? {
            action: {
              label: `سعر العرض رقم ${next.sequence}`,
              link: `/supervision/bids/${next.id}/prices`,
            },
          }
        : { who: holder('إدخال أسعار العروض') }),
    };
  }
  if (archivedSession(t, TenderPhase.Financial)) return awardStep(t);
  return paperOrSession(
    t,
    TenderPhase.Financial,
    'أُدخلت الأسعار ورُتّبت العروض. يُكتب المحضر بتوصية اللجنة.',
  );
}

/** وثيقة من هذا النوع لم تُؤرشف بعد. والمؤرشفة لفائز انسحب سجل لما كان */
const openPaper = (t: SupervisionTender, kind: number) =>
  t.papers.find(
    (p) =>
      p.kind === kind &&
      p.status !== DocumentStatus.Archived &&
      p.status !== DocumentStatus.Cancelled,
  );

function awardStep(t: SupervisionTender): Step {
  const paper = openPaper(t, DocumentKind.TenderAward);
  if (paper) return paperStep(paper, 'كتاب الترسية');
  if (!t.validBidsCount)
    return {
      title: 'أعلن فشل العملية',
      note: 'لم يبقَ عرض ينافس.',
      ...(t.canFail
        ? { action: { label: 'إعلان الفشل', run: 'Fail' } }
        : { who: holder('إعلان الفشل والإلغاء وانسحاب الفائز') }),
    };
  // كتاب مؤرشف والعملية ما زالت في المالي: انسحب من أُرسيت عليه
  const withdrew = t.papers.some((p) => p.kind === DocumentKind.TenderAward);
  return {
    title: 'اكتب كتاب الترسية',
    note: withdrew
      ? 'انسحب الفائز بعد اعتماد ترسيته. تُرسى العملية على عرض آخر بسبب يُكتب في الكتاب، أو يُعلن فشلها.'
      : 'اعتُمد محضر الجلسة المالية. تُرسى العملية على من أوصى به، أو يُعلن فشلها إن أوصى بذلك.',
    ...(t.canAddAward
      ? { action: { label: 'كتاب الترسية', run: 'award' } }
      : { who: holder('إضافة كتب اعتماد الترسية') }),
  };
}

/** بعد الترسية: يُخطَر الفائز، ثم يُنشأ عقده ويُوقَّع */
function awardedStep(t: SupervisionTender): Step {
  const notice = openPaper(t, DocumentKind.AwardNotice);
  if (notice) return paperStep(notice, 'إخطار الفائز');
  const until = t.awardDeadline ? `مهلة الفائز حتى ${dayText(t.awardDeadline)}.` : '';
  if (t.contractId)
    return {
      title: 'أكمل العقد ووقّعه',
      note: `العقد ${t.contractStatusName}. ${until}`,
      action: { label: 'فتح العقد', link: `/supervision/contracts/${t.contractId}` },
    };
  if (!t.awardDeadline)
    return {
      title: 'أخطر الفائز بالترسية',
      note: `أُرسيت على ${t.winnerName}. يحدد الإخطار مهلته لاستكمال التعاقد.`,
      ...(t.canAddNotice
        ? { action: { label: 'إخطار الفائز', run: 'notice' } }
        : { who: holder('إضافة وثائق الموقع') }),
    };
  return {
    title: 'أنشئ العقد من الترسية',
    note: `${until} يُنشأ العقد بشروط العملية وأسعار الفائز، ثم يُراجَع ويُوقَّع.`,
    ...(t.canCreateContract
      ? { action: { label: 'إنشاء العقد', run: 'contract' } }
      : { who: holder('إنشاء العقود') }),
  };
}

function closedStep(t: SupervisionTender): Step {
  if (t.status === TenderStatus.Contracted)
    return {
      title: 'تم التعاقد',
      note: `${t.winnerName}: العقد ${t.contractStatusName ?? ''}`,
      ...(t.contractId
        ? { action: { label: 'فتح العقد', link: `/supervision/contracts/${t.contractId}` } }
        : {}),
    };
  if (t.nextTenderId)
    return {
      title: `أُعيد طرحها في ${t.nextTenderNumber}`,
      note: 'يُتابَع العمل في العملية الجديدة.',
      action: { label: 'فتح العملية الجديدة', link: `/supervision/tenders/${t.nextTenderId}` },
    };
  return {
    title: `العملية ${t.statusName}`,
    note: 'يُعاد طرحها بطلب جديد يُنسخ منها، ويُعدَّل قبل اعتماده.',
    ...(t.canRetender
      ? { action: { label: 'إعادة الطرح', run: 'retender' } }
      : { who: holder('إضافة طلبات التعاقد') }),
  };
}

/** تبويب التظلمات في صفحة العملية */
const complaintsTab = (t: SupervisionTender) => ({
  label: 'التظلمات',
  link: `/supervision/tenders/${t.id}`,
  query: { tab: 'complaints' },
});

function objectionStep(t: SupervisionTender, now: Date): Step {
  if (t.canOpenFinancial)
    return {
      title: 'افتح المغلفات المالية',
      note: 'انتهت مهلة الاعتراض، ولا تظلم ينتظر البت.',
      action: { label: 'فتح المالي', run: 'financial' },
    };
  if (t.pendingComplaintsCount)
    return {
      title: 'بُتّ في التظلمات',
      note: `تظلمات تنتظر البت: ${t.pendingComplaintsCount}. يُفتح المالي بعد البت فيها.`,
      action: complaintsTab(t),
    };
  if (t.objectionEndsOn && localDateInput(now) <= t.objectionEndsOn.slice(0, 10))
    return {
      title: `مهلة الاعتراض حتى ${dayText(t.objectionEndsOn)}`,
      note: 'تُسجَّل فيها تظلمات العارضين على النتيجة الفنية، ثم يُفتح المالي.',
      ...(t.canAddComplaint ? { action: complaintsTab(t) } : {}),
    };
  return {
    title: 'افتح المغلفات المالية',
    note: 'انتهت مهلة الاعتراض.',
    who: holder('تقييم العروض'),
  };
}

/** ما الذي تنتظره عملية التعاقد الآن: ما هو، ومن ينفّذه، وزرّه */
export function tenderNextStep(t: SupervisionTender, now = new Date()): Step {
  switch (t.status) {
    case TenderStatus.Draft:
      return draftStep(t);
    case TenderStatus.Approved:
      return {
        title: t.path === TenderPath.Direct ? 'اطلب عروض الأسعار' : 'أعلن عن العملية',
        note: 'بتسجيل الإعلان ومدة التقديم يبدأ استلام العروض.',
        ...(t.canAnnounce
          ? { action: { label: 'تسجيل الإعلان', run: 'announce' } }
          : { who: holder('الإعلان عن عمليات التعاقد') }),
      };
    case TenderStatus.Receiving:
      return receivingStep(t, now);
    case TenderStatus.DocumentsOpening:
      return sessionStep(t, TenderPhase.Documents, BidStatus.Received);
    case TenderStatus.TechnicalEvaluation:
      return sessionStep(t, TenderPhase.Technical, BidStatus.Qualified);
    case TenderStatus.ObjectionPeriod:
      return objectionStep(t, now);
    case TenderStatus.FinancialOpening:
      return financialStep(t);
    case TenderStatus.Awarded:
      return awardedStep(t);
    default:
      return closedStep(t);
  }
}
