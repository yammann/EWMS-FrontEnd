import { StudyApproval, StudyDecision, StudyProject, StudyProjectStatus, StudyQualityPhase, StudyTrack } from '../data-access/studies.models';

/** موقّعو تسليم المشروع بحسب المسار (StudyRules.RequiredSigners في الخادم، 2026-12-05) */
export function handoverSigners(track: number | null | undefined): string {
  return track === StudyTrack.Coordination
    ? 'التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع'
    : 'إدارة المشاريع ثم رئيس الفرع';
}

const time = (v: string | null | undefined) => (v ? Date.parse(v) : NaN);

/**
 * إعادة الجودة القائمة: المشروع في عمل الأقسام وأعاده ضبط الجودة بعد آخر إحالة. السبب لا يُمسح في الخادم (سجلّ)، فلا يكفي
 * وجوده: بعد جولة أُعيدت ثم اعتُمدت ورُفض تسليمها يعود المشروع إلى الخطوة 1 وليس ذلك إعادةً من الجودة (قاعدة السلسلة نفسها).
 */
export function qualityReturnPending(p: Pick<StudyProject, 'qualityPhase' | 'qualityReturnReason' | 'qualityReturnedAt' | 'qualityReferredAt'>): boolean {
  if (p.qualityPhase !== StudyQualityPhase.Execution || !p.qualityReturnReason || !p.qualityReturnedAt) return false;
  return !p.qualityReferredAt || time(p.qualityReturnedAt) > time(p.qualityReferredAt);
}

/**
 * رفض التسليم الذي أعاد المشروع إلى الأقسام: المشروع جارٍ أو معلّق في الخطوة 1، وآخر سطر مرفوض من سطور التسليم لم تتبعه
 * إحالة إلى الجودة. سطور التسليم تبقى حتى تُستبدل بتأكيد طباعة جديد، فبعد إحالة جديدة لا يُذكر الرفض القديم.
 * لا يظهر لمن لا يرى سطور التواقيع (approvals فارغة له).
 */
export function handoverRejection(p: Pick<StudyProject, 'status' | 'qualityPhase' | 'qualityReferredAt' | 'approvals'>): StudyApproval | null {
  if (p.qualityPhase !== StudyQualityPhase.Execution || p.status === StudyProjectStatus.Completed || p.status === StudyProjectStatus.Cancelled) return null;
  const rejected = p.approvals
    .filter(a => a.decision === StudyDecision.Rejected && a.decidedAt)
    .sort((a, b) => time(b.decidedAt) - time(a.decidedAt))[0];
  if (!rejected) return null;
  return p.qualityReferredAt && time(p.qualityReferredAt) > time(rejected.decidedAt) ? null : rejected;
}

/** السطر الذي جاء دوره في تسليم المشروع: أول سطر معلّق بعد توقيعات إيجابية كلها (لا رفض قبله) */
export function nextHandoverSigner(approvals: readonly StudyApproval[]): StudyApproval | null {
  for (const a of [...approvals].sort((x, y) => x.sortOrder - y.sortOrder)) {
    if (a.decision === StudyDecision.Pending) return a;
    if (a.decision === StudyDecision.Rejected) return null;
  }
  return null;
}
