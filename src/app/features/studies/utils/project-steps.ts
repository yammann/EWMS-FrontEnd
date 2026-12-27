import {
  ProjectStage,
  StudyApproval,
  StudyDecision,
  StudyProject,
  StudyProjectStatus,
  StudyQualityPhase,
  StudyTrack,
} from '../data-access/studies.models';

/** موقّعو اعتماد الجدول الزمني لتنفيذ المشروع بحسب المسار (StudyRules في الخادم، 2026-12-10) */
export function scheduleSigners(track: number | null | undefined): string {
  return track === StudyTrack.Coordination
    ? 'ضبط الجودة ثم التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع'
    : 'إدارة التصميم ثم إدارة المشاريع ثم رئيس الفرع';
}

/** من يؤكد تسليم المشروع (2026-12-10: تأكيد واحد بلا رفض، أي مسار) */
export const HANDOVER_CONFIRMERS = 'الديوان أو التنسيق والارتباط';

/** أُعيد فتح المشروع بعد تسليمه (V2…): يكتمل بتوقيع رئيس الفرع على اعتماد الجودة، بلا جدول زمني ولا طباعة ولا تسليم (2026-12-20) */
export function isReopened(p: Pick<StudyProject, 'version'> | null | undefined): boolean {
  return (p?.version ?? 1) > 1;
}

/** شارة الإصدار بجانب الكود («V2»)؛ الإصدار الأول بلا شارة */
export function versionBadge(
  p: Pick<StudyProject, 'version' | 'versionLabel'> | null | undefined,
): string | null {
  return isReopened(p) ? p!.versionLabel || `V${p!.version}` : null;
}

/**
 * مرحلة عمل أو جودة (لا مستند) محسوبة على الإصدار المعطى: منها وحدها نسبة الإنجاز وسقف الأوزان والإحالة إلى الجودة
 * (StudyRules.InCurrentVersion في الخادم، 2026-12-26)
 */
export function inVersion(
  s: Pick<ProjectStage, 'linkedDocument' | 'projectVersion'>,
  version: number | undefined,
): boolean {
  return !s.linkedDocument && (s.projectVersion ?? 1) === (version ?? 1);
}

/** اسم خطوة المشروع للعرض: اسم الخطوة 5 من الخادم «بانتظار تأكيد التسليم» ولو اكتمل المشروع، فيُستبدل بما انتهى إليه */
export function phaseLabel(
  p: Pick<
    StudyProject,
    'status' | 'qualityPhase' | 'qualityPhaseName' | 'version' | 'versionLabel'
  >,
): string {
  if (p.status !== StudyProjectStatus.Completed || p.qualityPhase !== StudyQualityPhase.Archived)
    return p.qualityPhaseName;
  return isReopened(p) ? `اكتمل الإصدار ${versionBadge(p)}` : 'سُلِّم المشروع';
}

const time = (v: string | null | undefined) => (v ? Date.parse(v) : NaN);

/**
 * رفض المخطط القائم: المشروع في الخطوة 3 (بانتظار المخطط) وأحد موقّعي المخطط رفضه بعد اعتماد الجودة. يعيد السبب ومن رفض
 * (السطر المرفوض من الجولة السابقة يبقى في scheduleApprovals حتى يُعاد التأكيد؛ قد لا يصل لمن لا يرى المخطط فيُكتفى بالسبب).
 */
export function scheduleRejection(
  p: Pick<
    StudyProject,
    | 'qualityPhase'
    | 'qualityApprovedAt'
    | 'scheduleReturnedAt'
    | 'scheduleReturnReason'
    | 'scheduleApprovals'
  >,
): { reason: string; at: string; signer: StudyApproval | null } | null {
  if (
    p.qualityPhase !== StudyQualityPhase.QualityApproved ||
    !p.scheduleReturnReason ||
    !p.scheduleReturnedAt
  )
    return null;
  if (p.qualityApprovedAt && time(p.qualityApprovedAt) > time(p.scheduleReturnedAt)) return null;
  const signer =
    (p.scheduleApprovals ?? [])
      .filter((a) => a.decision === StudyDecision.Rejected)
      .sort((a, b) => time(b.decidedAt) - time(a.decidedAt))[0] ?? null;
  return { reason: p.scheduleReturnReason, at: p.scheduleReturnedAt, signer };
}

/** السطر الذي جاء دوره في سلسلة تواقيع: أول سطر معلّق بعد توقيعات إيجابية كلها (لا رفض قبله) */
export function nextSigner(approvals: readonly StudyApproval[]): StudyApproval | null {
  for (const a of [...approvals].sort((x, y) => x.sortOrder - y.sortOrder)) {
    if (a.decision === StudyDecision.Pending) return a;
    if (a.decision === StudyDecision.Rejected) return null;
  }
  return null;
}

/** اعتمده ضبط الجودة وينتظر توقيع رئيس الفرع (2026-12-12): الخطوة 2 ومعها اعتماد الجودة */
export function qualityAwaitingBranchHead(
  p: Pick<StudyProject, 'qualityPhase' | 'qualityApprovedAt'>,
): boolean {
  return p.qualityPhase === StudyQualityPhase.QualityControl && !!p.qualityApprovedAt;
}

/**
 * إعادة رئيس الفرع القائمة: المشروع عند ضبط الجودة بلا اعتماد، وأعاد رئيس الفرع الاعتماد بعد آخر إحالة (السبب لا يُمسح: سجلّ).
 * يعيد السبب ووقته لملاحظة قسم الجودة.
 */
export function qualityBranchHeadReturn(
  p: Pick<
    StudyProject,
    | 'qualityPhase'
    | 'qualityApprovedAt'
    | 'qualityReferredAt'
    | 'qualityBranchHeadReturnedAt'
    | 'qualityBranchHeadReturnReason'
  >,
): { reason: string; at: string } | null {
  if (p.qualityPhase !== StudyQualityPhase.QualityControl || p.qualityApprovedAt) return null;
  if (!p.qualityBranchHeadReturnedAt || !p.qualityBranchHeadReturnReason) return null;
  if (p.qualityReferredAt && !(time(p.qualityBranchHeadReturnedAt) > time(p.qualityReferredAt)))
    return null;
  return { reason: p.qualityBranchHeadReturnReason, at: p.qualityBranchHeadReturnedAt };
}

/**
 * إعادة الجودة القائمة: المشروع في عمل الأقسام وأعاده ضبط الجودة بعد آخر إحالة. السبب لا يُمسح في الخادم (سجلّ)، فلا يكفي
 * وجوده: بعد جولة أُعيدت ثم اعتُمدت ورُفض تسليمها يعود المشروع إلى الخطوة 1 وليس ذلك إعادةً من الجودة (قاعدة السلسلة نفسها).
 */
export function qualityReturnPending(
  p: Pick<
    StudyProject,
    'qualityPhase' | 'qualityReturnReason' | 'qualityReturnedAt' | 'qualityReferredAt'
  >,
): boolean {
  if (
    p.qualityPhase !== StudyQualityPhase.Execution ||
    !p.qualityReturnReason ||
    !p.qualityReturnedAt
  )
    return false;
  return !p.qualityReferredAt || time(p.qualityReturnedAt) > time(p.qualityReferredAt);
}

/**
 * رفض تسليم قديم (سطور التسليم 2026-12-05 → 12-10؛ التسليم اليوم تأكيد بلا رفض) أعاد المشروع إلى الأقسام: المشروع جارٍ أو
 * معلّق في الخطوة 1، وآخر سطر مرفوض من سطور التسليم لم تتبعه إحالة إلى الجودة. بعد إحالة جديدة لا يُذكر الرفض القديم.
 * لا يظهر لمن لا يرى سطور التواقيع (approvals فارغة له).
 */
export function handoverRejection(
  p: Pick<StudyProject, 'status' | 'qualityPhase' | 'qualityReferredAt' | 'approvals'>,
): StudyApproval | null {
  if (
    p.qualityPhase !== StudyQualityPhase.Execution ||
    p.status === StudyProjectStatus.Completed ||
    p.status === StudyProjectStatus.Cancelled
  )
    return null;
  const rejected = p.approvals
    .filter((a) => a.decision === StudyDecision.Rejected && a.decidedAt)
    .sort((a, b) => time(b.decidedAt) - time(a.decidedAt))[0];
  if (!rejected) return null;
  return p.qualityReferredAt && time(p.qualityReferredAt) > time(rejected.decidedAt)
    ? null
    : rejected;
}
