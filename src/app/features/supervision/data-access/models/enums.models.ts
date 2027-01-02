/** فرع الإشراف الهندسي — قيم الـ Enums (EWMSSS/Domain/Enums/EngineeringSupervision). الأسماء العربية من SupervisionLookups/Enums */

/** مفاتيح القوائم الثابتة في SupervisionLookups/Enums */
export type SupervisionEnumKey =
  | 'changeRequester'
  | 'warningReason'
  | 'projectStatus'
  | 'workType'
  | 'currency'
  | 'contractorKind'
  | 'contractorStatus'
  | 'contractStatus'
  | 'guaranteeKind'
  | 'guaranteeForm'
  | 'guaranteeStatus'
  | 'attachmentKind'
  | 'documentKind'
  | 'documentSource'
  | 'documentStatus'
  | 'committeeRole'
  | 'visitType'
  | 'visitState'
  | 'checkResult'
  | 'findingPriority'
  | 'findingStatus'
  | 'followUpResult'
  | 'signerRole'
  | 'approvalDecision'
  | 'acceptanceResult'
  | 'evaluationRecommendation'
  | 'evaluationGrade'
  | 'checkedReferences'
  | 'qualityCheckResult'
  | 'tenderPath'
  | 'tenderClosingCause'
  | 'tenderStatus'
  | 'tenderPhase'
  | 'bidStatus'
  | 'complaintDecision'
  | 'waitingStep'
  | 'deadlineKind'
  | 'entityType'
  | 'logAction';

export interface SupervisionEnumValue {
  value: number;
  name: string;
}

export const ProjectStatus = { Running: 1, Suspended: 2, Completed: 3, Cancelled: 4 } as const;

export const ContractStatus = {
  Preparing: 1,
  AwaitingCertification: 2,
  AwaitingCommencement: 3,
  Running: 4,
  WorksEnded: 5,
  ProvisionallyAccepted: 6,
  FinallyAccepted: 7,
  Terminated: 8,
  Cancelled: 9,
} as const;

export const ContractorStatus = { Active: 1, Suspended: 2, Banned: 3 } as const;

export const Currency = { Usd: 1, Syp: 2 } as const;

export const GuaranteeKind = { Initial: 1, Final: 2 } as const;
export const GuaranteeForm = { Bank: 1, Cheque: 2, Cash: 3, Exemption: 4 } as const;
export const GuaranteeStatus = { Held: 1, Released: 2, Forfeited: 3 } as const;

export const ComplaintDecision = { Pending: 1, Accepted: 2, Rejected: 3 } as const;

/** صاحب المرفق وصاحب سطر السجل (القيم نفسها) */
export const SupervisionOwner = {
  Project: 1,
  Contract: 2,
  Contractor: 3,
  Guarantee: 4,
  Document: 9,
  Tender: 10,
  Bid: 11,
} as const;
export type SupervisionOwner = (typeof SupervisionOwner)[keyof typeof SupervisionOwner];

export const AttachmentKind = {
  SignedScan: 1,
  FieldPhoto: 2,
  Letter: 3,
  Other: 4,
  Justification: 5,
} as const;

/** 6 غير مستعمل في الباكاند (محجوز). من 23 فما فوق وثائق الاستلام والتعاقد: تُوقَّع إلكترونياً */
export const DocumentKind = {
  Committee: 1,
  SiteReceipt: 2,
  Commencement: 3,
  Visit: 4,
  QuantityReport: 5,
  MaterialReport: 7,
  EndOfWorks: 8,
  AreaBook: 9,
  DailyReport: 10,
  MeetingMinutes: 11,
  OtherPaper: 12,
  ContractChange: 20,
  ContractAnnex: 21,
  ContractorWarning: 22,
  Penalty: 23,
  Evaluation: 24,
  ProvisionalCommittee: 40,
  QualityReport: 41,
  QuantitySurvey: 42,
  PriceMatch: 43,
  MaterialMatch: 44,
  ProvisionalAcceptance: 45,
  InvestmentHandover: 46,
  FinalCommittee: 47,
  FinalAcceptance: 48,
  /** لجنة فض العروض الفنية (للوثائق والفني)، ولجنة فض العروض المالية */
  TechnicalOpeningCommittee: 60,
  FinancialOpeningCommittee: 61,
  TenderSession: 62,
  TenderAward: 63,
  AwardNotice: 64,
} as const;
export type DocumentKind = (typeof DocumentKind)[keyof typeof DocumentKind];

export const TenderPath = { Direct: 1, Public: 2, MultiStage: 3 } as const;
export const TenderStatus = {
  Draft: 1,
  Approved: 2,
  Receiving: 3,
  DocumentsOpening: 4,
  TechnicalEvaluation: 5,
  /** بعد إعلان النتائج الفنية وقبل فتح المالي، إن كان للفرع مهلة اعتراض */
  ObjectionPeriod: 6,
  FinancialOpening: 7,
  Awarded: 8,
  Contracted: 9,
  Failed: 10,
  Cancelled: 11,
} as const;
/** تصنيف سبب فشل عملية التعاقد أو إلغائها؛ أسماؤه من القوائم الثابتة */
export const TenderClosingCause = { Other: 6 } as const;
export const BidStatus = {
  Received: 1,
  Qualified: 2,
  Excluded: 3,
  TechnicallyPassed: 4,
  TechnicallyFailed: 5,
  Awarded: 6,
  Reserve: 7,
  NotAwarded: 8,
  Withdrawn: 9,
} as const;
/** المغلفات: يُقيَّم كل منها في جلسته */
export const TenderPhase = { Documents: 1, Technical: 2, Financial: 3 } as const;

export const DocumentSource = { Administration: 1, ExecutingBranch: 2 } as const;
/** 2 و4 لوثائق الاستلام الموقّعة إلكترونياً */
export const DocumentStatus = {
  Draft: 1,
  PendingSignatures: 2,
  Archived: 3,
  Rejected: 4,
  Cancelled: 5,
} as const;
export const AcceptanceResult = { Accepted: 1, AcceptedWithNotes: 2, Rejected: 3 } as const;
/** المنظم في لجنتي الفض: يحضر بلا صوت ولا توقيع. والمتمم في محضر جلسة بعينها: يصوّت ويوقّع مع أعضائها */
export const CommitteeRole = { Chairman: 1, Member: 2, Organizer: 3, Complementary: 4 } as const;

export const VisitType = { Periodic: 1, Final: 2, Emergency: 3 } as const;
export const VisitState = {
  Planned: 1,
  AwaitingResults: 2,
  AwaitingArchive: 3,
  Archived: 4,
  Cancelled: 5,
} as const;

/** نتيجة فحص في زيارة (1، 3، 5)، أو تقييم في تقرير لجنة الجودة (1 إلى 4) */
export const CheckResult = {
  Conforming: 1,
  ConformingWithNotes: 2,
  NonConforming: 3,
  Severe: 4,
  NeedsTest: 5,
} as const;
/** فحص تلزمه ملاحظة تعالجه */
export const isNonConforming = (result: number) =>
  result === CheckResult.NonConforming || result === CheckResult.Severe;
export const FindingPriority = { Urgent: 1, Normal: 2 } as const;
export const FindingStatus = { Open: 1, Closed: 2 } as const;
export const FollowUpResult = { Closed: 1, Continues: 2 } as const;
