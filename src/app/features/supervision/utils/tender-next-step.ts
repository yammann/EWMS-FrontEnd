import { formatDate } from '@angular/common';
import { NextStepView, holder } from '../components/common/next-step-line';
import { SupervisionTender, TenderPath, TenderStatus } from '../data-access/supervision.models';
import { bidsAr } from './counts';

/** ما تنفّذه صفحة العملية نفسها: مباشرة أو في نافذة */
export type TenderRun = 'approve' | 'announce' | 'extend' | 'receive';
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
      note: 'يُمدَّد التقديم، أو يُعلن فشل العملية بسبب.',
      ...(t.canExtend
        ? { action: { label: 'تمديد التقديم', run: 'extend' } }
        : { who: holder('الإعلان عن عمليات التعاقد') }),
    };
  return {
    title: 'ابدأ فتح العروض',
    note: `انتهى التقديم في ${time(t.closesAt)}، والمسجَّل ${bidsAr(t.bidsCount)}.`,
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
    default:
      return { title: t.statusName, note: '' };
  }
}
