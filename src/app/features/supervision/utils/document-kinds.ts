import {
  ContractStatus,
  DocumentKind,
  ProjectStatus,
  SupervisionContract,
} from '../data-access/supervision.models';

/** قرارا لجنتي الاستلام المؤقت والنهائي: لعقد بعينه، بأعضائهما، ويوقّعهما رئيس الفرع إلكترونياً */
export const ACCEPTANCE_COMMITTEES: readonly number[] = [
  DocumentKind.ProvisionalCommittee,
  DocumentKind.FinalCommittee,
];

/** قرارا لجنتي الفض، الفنية والمالية: لكل عمليات الفرع حتى تنتهي مدتهما، فلا مشروع لهما ولا عقد */
export const OPENING_COMMITTEES: readonly number[] = [
  DocumentKind.TechnicalOpeningCommittee,
  DocumentKind.FinancialOpeningCommittee,
];

/** أنواع تُضاف وتُعدَّل من صفحة الوثائق (رأسها يكفيها)؛ ولبقية الأنواع صفحاتها */
export const GENERAL_KINDS: readonly number[] = [
  DocumentKind.Committee,
  DocumentKind.SiteReceipt,
  DocumentKind.Commencement,
  DocumentKind.EndOfWorks,
  DocumentKind.AreaBook,
  DocumentKind.DailyReport,
  DocumentKind.MeetingMinutes,
  DocumentKind.OtherPaper,
  DocumentKind.AwardNotice,
  ...ACCEPTANCE_COMMITTEES,
  ...OPENING_COMMITTEES,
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

/** محضرا الاستلام المؤقت والنهائي */
export const ACCEPTANCE_KINDS: readonly number[] = [
  DocumentKind.ProvisionalAcceptance,
  DocumentKind.FinalAcceptance,
];

const PAGES: Record<number, string> = {
  [DocumentKind.Visit]: '/supervision/visits',
  [DocumentKind.QuantityReport]: '/supervision/quantities',
  [DocumentKind.QuantitySurvey]: '/supervision/quantities',
  [DocumentKind.MaterialReport]: '/supervision/materials',
  [DocumentKind.MaterialMatch]: '/supervision/materials',
  [DocumentKind.QualityReport]: '/supervision/quality-reports',
  [DocumentKind.PriceMatch]: '/supervision/price-matches',
  [DocumentKind.ContractChange]: '/supervision/contract-changes',
  [DocumentKind.ContractAnnex]: '/supervision/contract-annexes',
  [DocumentKind.ContractorWarning]: '/supervision/warnings',
  [DocumentKind.Penalty]: '/supervision/penalties',
  [DocumentKind.InvestmentHandover]: '/supervision/investment-handovers',
  [DocumentKind.Evaluation]: '/supervision/evaluations',
  [DocumentKind.ProvisionalAcceptance]: '/supervision/acceptances',
  [DocumentKind.FinalAcceptance]: '/supervision/acceptances',
  [DocumentKind.TenderSession]: '/supervision/tender-sessions',
  [DocumentKind.TenderAward]: '/supervision/tender-awards',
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
 * العقد يقبل وثائق ميدانية: موقّع (ولو انتهى أمره) ومشروعه مفتوح. لتعطيل ما لا يقبل في قائمة اختيار العقد؛
 * أما أزرار الإضافة فمن أعلام الخادم (canAddDocument وأخواته).
 */
export const takesDocuments = (contract: Pick<SupervisionContract, 'status' | 'projectStatus'>) =>
  isProjectOpen(contract.projectStatus) &&
  contract.status !== ContractStatus.Preparing &&
  contract.status !== ContractStatus.Cancelled;

const { WorksEnded, ProvisionallyAccepted, FinallyAccepted, Running, Terminated } = ContractStatus;
const SETTLING = [WorksEnded, ProvisionallyAccepted, Terminated];
/** حالات العقد التي تُضاف فيها كل وثيقة استلام (SupervisionDocumentRules.StageProblem في الخادم، وله الكلمة الأخيرة) */
const STAGES: Record<number, readonly number[]> = {
  // المفسوخ تُسجَّل له أيامه المبررة وحدها
  [DocumentKind.ContractChange]: [Running, WorksEnded, Terminated],
  [DocumentKind.ContractorWarning]: [
    ContractStatus.AwaitingCertification,
    ContractStatus.AwaitingCommencement,
    Running,
    WorksEnded,
    ProvisionallyAccepted,
  ],
  [DocumentKind.ProvisionalCommittee]: [WorksEnded],
  [DocumentKind.ProvisionalAcceptance]: [WorksEnded],
  [DocumentKind.QualityReport]: SETTLING,
  [DocumentKind.QuantitySurvey]: SETTLING,
  [DocumentKind.PriceMatch]: SETTLING,
  [DocumentKind.MaterialMatch]: SETTLING,
  [DocumentKind.Penalty]: SETTLING,
  [DocumentKind.FinalCommittee]: [ProvisionallyAccepted],
  [DocumentKind.FinalAcceptance]: [ProvisionallyAccepted],
  [DocumentKind.InvestmentHandover]: [Running, ...SETTLING, FinallyAccepted],
  [DocumentKind.Evaluation]: [Running, ...SETTLING, FinallyAccepted],
};

/** لخطوات الاستلام معنى: من المباشرة، ولعقد مفسوخ لتصفية حسابه */
export const takesAcceptance = (
  contract: Pick<SupervisionContract, 'status' | 'commencementDate'>,
) => !!contract.commencementDate && contract.status !== ContractStatus.Cancelled;

/** العقد يقبل وثيقة من هذا النوع؛ والأوراق الميدانية يكفيها عقد موقّع */
export const takesKind = (
  contract: Pick<SupervisionContract, 'status' | 'projectStatus'>,
  kind: number,
) => takesDocuments(contract) && (STAGES[kind]?.includes(contract.status) ?? true);
