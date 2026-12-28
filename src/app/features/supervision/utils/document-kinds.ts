import {
  ContractStatus,
  DocumentKind,
  ProjectStatus,
  SupervisionContract,
} from '../data-access/supervision.models';

/** أنواع تُضاف وتُعدَّل من صفحة الوثائق (رأسها يكفيها)؛ وللزيارة والحصر والمواد صفحاتها، ولوثائق الاستلام تواقيعها */
export const GENERAL_KINDS: readonly number[] = [
  DocumentKind.Committee,
  DocumentKind.SiteReceipt,
  DocumentKind.Commencement,
  DocumentKind.EndOfWorks,
  DocumentKind.AreaBook,
  DocumentKind.DailyReport,
  DocumentKind.MeetingMinutes,
  DocumentKind.OtherPaper,
];

/** ورق أرشيف لا حقول له: ملخصه إلزامي وبه يُبحث عنه */
export const SUMMARY_KINDS: readonly number[] = [
  DocumentKind.AreaBook,
  DocumentKind.DailyReport,
  DocumentKind.MeetingMinutes,
  DocumentKind.OtherPaper,
];

/** تخص عقداً بعينه، وتاريخها المؤثر يغيّر حالته: أمر المباشرة وكتاب انتهاء الأعمال */
export const MILESTONE_KINDS: readonly number[] = [
  DocumentKind.Commencement,
  DocumentKind.EndOfWorks,
];

const PAGES: Record<number, string> = {
  [DocumentKind.Visit]: '/supervision/visits',
  [DocumentKind.QuantityReport]: '/supervision/quantities',
  [DocumentKind.QuantitySurvey]: '/supervision/quantities',
  [DocumentKind.MaterialReport]: '/supervision/materials',
  [DocumentKind.MaterialMatch]: '/supervision/materials',
};

/** صفحة الوثيقة حسب نوعها: الرقم نفسه في كل المسارات */
export const documentLink = (doc: { id: number; kind: number }): [string, number] => [
  PAGES[doc.kind] ?? '/supervision/documents',
  doc.id,
];

/** المشروع يقبل العمل فيه: جارٍ أو معلّق */
export const isProjectOpen = (status: number) =>
  status === ProjectStatus.Running || status === ProjectStatus.Suspended;

/**
 * العقد يقبل وثائق ميدانية: موقّع (ولو انتهى أمره) ومشروعه مفتوح. محسوبة هنا لأن الخادم لا يعيد بعدُ علماً لها
 * (canAddDocument وأخواته مطلوبة منه).
 */
export const takesDocuments = (contract: Pick<SupervisionContract, 'status' | 'projectStatus'>) =>
  isProjectOpen(contract.projectStatus) &&
  contract.status !== ContractStatus.Preparing &&
  contract.status !== ContractStatus.Cancelled;
