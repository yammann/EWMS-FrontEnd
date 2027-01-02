import {
  SupervisionCommitteeMemberInput,
  SupervisionDocument,
  SupervisionDocumentContract,
  SupervisionFinding,
  SupervisionFindingFollowUp,
  SupervisionSignature,
  SupervisionVisitCheck,
  SupervisionVisitCheckInput,
  SupervisionVisitFindingInput,
  SupervisionVisitFollowUpInput,
} from './documents.models';

/** فرع الإشراف الهندسي — الاستلام: التوقيع الإلكتروني، وخطوات استلام العقد، ووثائقها (نسخة من DTOs الباكاند EngineeringSupervision) */

// ─────────── التوقيع ───────────

export interface SupervisionDecisionInput {
  /** 2 موافق، 3 موافق بملاحظات، 4 مرفوض (يعيد الوثيقة إلى من أعدّها) */
  decision: number;
  /** إلزامية للنوعين 3 و4 */
  note?: string | null;
  /** لمخالصات محضر الاستلام المؤقت وحدها، بعملة العقد */
  deductionAmount?: number | null;
}

/** توقيع جاء دوره وينتظر المستخدم */
export interface SupervisionPendingApproval {
  /** رقم التوقيع */
  id: number;
  capacity: string;
  signatureKind: number;
  role: number | null;
  title: string | null;
  isClearance: boolean;
  documentId: number;
  documentKind: number;
  documentKindName: string;
  documentNumber: string;
  documentDate: string;
  /** فارغة لقراري لجنتي الفض */
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  /** لوثائق التعاقد */
  tenderId: number | null;
  tenderNumber: string | null;
  tenderTitle: string | null;
  contractId: number | null;
  contractNumber: string | null;
  contractTitle: string | null;
  contractorName: string | null;
  /** آخر توقيع قبله، وإلا الإرسال */
  waitingSince: string;
  waitingDays: number;
}

/** توقيع كما يُطبع: بصورته لحظة القرار */
export interface SupervisionPrintSignature {
  signature: SupervisionSignature;
  decidedAtHijri: string | null;
  /** data-URL؛ null = مربع فارغ */
  image: string | null;
}

/** ما تشترك فيه مطبوعات الإشراف كلها؛ وتفاصيل النوع من صفحته */
export interface SupervisionDocumentPrint {
  /** مرحلة العقد يوم تاريخ الوثيقة لا اليوم؛ null لوثيقة بلا عقد */
  contractStatusAtDate: number | null;
  contractStatusAtDateName: string | null;
  /** مدة العقد وإنجازه في تاريخ الوثيقة، بلا تمديد جاء بعدها */
  durationDaysAtDate: number | null;
  plannedEndAtDate: string | null;
  document: SupervisionDocument;
  /** فرع الإشراف في الترويسة */
  branchName: string;
  documentDateHijri: string;
  /** بيانات المشروع فارغة لقراري لجنتي الفض */
  ownerName: string | null;
  subOwnerName: string | null;
  executingBranchName: string | null;
  siteName: string | null;
  governorateName: string | null;
  area: string | null;
  /** طبيعة المشروع */
  workTypeName: string | null;
  executionOrderNumber: string | null;
  executionOrderDate: string | null;
  endOfWorksNumber: string | null;
  endOfWorksDate: string | null;
  signatures: SupervisionPrintSignature[];
}

// ─────────── خطوات الاستلام ───────────

export interface SupervisionAcceptanceStep {
  kind: number;
  kindName: string;
  paperCode: string | null;
  documentsCount: number;
  /** الوثيقة التي أتمّت الخطوة، وإلا آخر وثيقة منها؛ null لمن لا يعرض نوعها */
  documentId: number | null;
  number: string | null;
  documentDate: string | null;
  status: number | null;
  statusName: string | null;
  signaturesCount: number;
  signedCount: number;
  done: boolean;
  canCreate: boolean;
  /** لماذا لا تُضاف الآن */
  blockedReason: string | null;
}

export interface SupervisionAcceptanceProgress {
  contract: SupervisionDocumentContract;
  openFindings: number;
  steps: SupervisionAcceptanceStep[];
}

// ─────────── تقرير الجودة (41) ───────────

export interface SupervisionQualityReport {
  document: SupervisionDocument;
  visitedAt: string;
  /** 1 العقد وملحقاته، 2 المخططات والمواصفات، 4 جدول الكميات، 8 اعتمادات المواد */
  checkedReferences: number[];
  recommendations: string | null;
  conformingCount: number;
  conformingWithNotesCount: number;
  nonConformingCount: number;
  severeCount: number;
  findingsCount: number;
  closedFindingsCount: number;
  checks: SupervisionVisitCheck[];
  findings: SupervisionFinding[];
  followUps: SupervisionFindingFollowUp[];
  /** ملاحظات العقد المفتوحة التي لم يتابعها التقرير (للمسودة) */
  pendingFindings: SupervisionFinding[];
}

/** القوائم كاملة: ما غاب عن القائمة يُحذف، وقائمة null = بلا تغيير */
export interface SupervisionQualityReportInput {
  contractId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  visitedAt: string;
  checkedReferences: number[];
  recommendations?: string | null;
  members?: SupervisionCommitteeMemberInput[] | null;
  checks?: SupervisionVisitCheckInput[] | null;
  findings?: SupervisionVisitFindingInput[] | null;
  followUps?: SupervisionVisitFollowUpInput[] | null;
  rowVersion?: string | null;
}

// ─────────── مطابقة الكشوف (43) ───────────

export interface SupervisionPriceMatchLine {
  /** 0 = بند من العقد ليس في المطابقة */
  id: number;
  contractItemId: number;
  code: string;
  description: string;
  unit: string;
  statementsQuantity: number;
  /** المعتمدة ميدانياً حتى تقرير الكميات المعتمد */
  approvedQuantity: number;
  /** المعتمدة − الكشوف (السالب يُحسم من المقاول) */
  difference: number;
  unitPrice: number;
  differenceValue: number;
  note: string | null;
}

export interface SupervisionPriceMatch {
  document: SupervisionDocument;
  quantityReportId: number;
  quantityReportKind: number;
  quantityReportKindName: string;
  quantityReportNumber: string;
  quantityReportDate: string;
  measuredTo: string;
  quantityReportArchived: boolean;
  endOfWorksNumber: string | null;
  endOfWorksDate: string | null;
  statementsCount: number;
  finalStatementNumber: string | null;
  finalStatementDate: string | null;
  linesCount: number;
  differencesCount: number;
  approvedTotal: number;
  statementsTotal: number;
  toDeduct: number;
  toAdd: number;
  net: number;
  currency: number;
  currencyName: string;
  lines: SupervisionPriceMatchLine[];
}

export interface SupervisionPriceMatchLineInput {
  contractItemId: number;
  statementsQuantity: number | null;
  note?: string | null;
}

export interface SupervisionPriceMatchInput {
  contractId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  /** null عند الإضافة = آخر حصر فعلي مؤرشف وإلا آخر محضر، وعند التعديل = بلا تغيير */
  quantityReportId?: number | null;
  statementsCount: number;
  finalStatementNumber?: string | null;
  finalStatementDate?: string | null;
  /** كاملة (بند غاب عنها = صفر في الكشوف)؛ null = بلا تغيير */
  lines?: SupervisionPriceMatchLineInput[] | null;
  rowVersion?: string | null;
}

// ─────────── غرامة التأخير (23) ───────────

/** حساب الغرامة بكل أرقامه كما تُكتب في الكتاب */
export interface SupervisionPenaltyCalculation {
  /** الإنجاز التعاقدي، وآخر يوم في التأخير */
  delayFrom: string;
  delayTo: string;
  calendarDays: number;
  fridayDays: number;
  justifiedDays: number;
  /** التقويمية − الجمعة − المبررة */
  effectiveDays: number;
  dailyPercent: number;
  /** تتضاعف النسبة كل كم يوماً؛ null = لا تتضاعف */
  doublesEveryDays: number | null;
  capPercent: number;
  appliedPercent: number;
  isCapped: boolean;
  contractValue: number;
  statementsTotal: number | null;
  /** الأكبر بينهما */
  baseAmount: number;
  amount: number;
  currency: number;
  currencyName: string;
}

export interface SupervisionPenalty extends SupervisionPenaltyCalculation {
  document: SupervisionDocument;
}

export interface SupervisionPenaltyTerms {
  contractId: number;
  /** مجموع الكشوف النهائية بعملة العقد إن عُرف */
  statementsTotal?: number | null;
  /** لعقد مفسوخ لم يُسجَّل انتهاء أعماله وحده */
  delayTo?: string | null;
}

export interface SupervisionPenaltyInput extends SupervisionPenaltyTerms {
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  rowVersion?: string | null;
}

// ─────────── محضرا الاستلام (45 و48) ───────────

export interface SupervisionAcceptance {
  document: SupervisionDocument;
  committeeDocumentId: number;
  committeeNumber: string;
  committeeDate: string;
  committeeStatus: number;
  committeeStatusName: string;
  inspectionDate: string;
  /** 1 مقبول، 2 مقبول بملاحظات، 3 مرفوض */
  result: number;
  resultName: string;
  committeeNotes: string | null;
  warrantyStart: string | null;
  warrantyEnd: string | null;
  /** مدة الضمان في العقد */
  warrantyMonths: number;
  contractorSignerName: string | null;
  ownerDelegateName: string | null;
  claimNumber: string | null;
  claimDate: string | null;
  endOfWorksNumber: string | null;
  endOfWorksDate: string | null;
  provisionalNumber: string | null;
  provisionalDate: string | null;
  /** مجموع حسومات المخالصات */
  deductionsTotal: number;
  currency: number;
  currencyName: string;
}

export interface SupervisionAcceptanceInput {
  /** 45 مؤقت، 48 نهائي؛ لا يتغير بعد الإضافة */
  kind: number;
  contractId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  /** null عند الإضافة = آخر قرار للعقد، وعند التعديل = بلا تغيير */
  committeeDocumentId?: number | null;
  inspectionDate: string;
  result: number;
  /** تلزم مع 2 و3 */
  committeeNotes?: string | null;
  /** للمؤقت؛ null = من يوم الكشف ولمدة الضمان في العقد */
  warrantyStart?: string | null;
  warrantyEnd?: string | null;
  contractorSignerName?: string | null;
  ownerDelegateName?: string | null;
  /** للنهائي: كتاب مطالبة المقاول */
  claimNumber?: string | null;
  claimDate?: string | null;
  rowVersion?: string | null;
}

// ─────────── التسليم للاستثمار (46) ───────────

export interface SupervisionInvestmentHandover {
  document: SupervisionDocument;
  /** نهائي؛ وإلا مرحلي */
  isFinal: boolean;
  /** كل عمل في سطر */
  works: string;
  condition: string | null;
  delivererName: string | null;
  delivererTitle: string | null;
  receiverName: string | null;
  receiverTitle: string | null;
}

export interface SupervisionInvestmentHandoverInput {
  contractId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  isFinal: boolean;
  works: string;
  condition?: string | null;
  delivererName?: string | null;
  delivererTitle?: string | null;
  receiverName?: string | null;
  receiverTitle?: string | null;
  rowVersion?: string | null;
}

// ─────────── تقييم المقاول (24) ───────────

export interface SupervisionEvaluationCriterion {
  id: number;
  text: string;
  /** null = لم يُقيَّم بعد */
  score: number | null;
}

/** محور في بطاقة التقييم ببنوده ومجموعه */
export interface SupervisionEvaluationAxis {
  number: number;
  title: string;
  total: number;
  maxTotal: number;
  criteria: SupervisionEvaluationCriterion[];
}

export interface SupervisionEvaluation {
  document: SupervisionDocument;
  siteEngineerName: string | null;
  supervisingEngineerName: string | null;
  recommendation: number;
  recommendationName: string;
  criteriaCount: number;
  scoredCount: number;
  total: number;
  maxTotal: number;
  /** فارغة حتى تكتمل البنود */
  percent: number | null;
  grade: number | null;
  gradeName: string | null;
  axes: SupervisionEvaluationAxis[];
}

export interface SupervisionEvaluationInput {
  contractId: number;
  paperNumber?: string | null;
  documentDate: string;
  summary?: string | null;
  siteEngineerName?: string | null;
  supervisingEngineerName?: string | null;
  /** 1 الاستمرار، 2 الاستمرار مع إنذار، 3 تقليص الأعمال، 4 إيقاف التعاقد */
  recommendation: number;
  /** كاملة (بند غاب عنها = لم يُقيَّم بعد)؛ null = بلا تغيير */
  scores?: { criterionId: number; score: number }[] | null;
  rowVersion?: string | null;
}
