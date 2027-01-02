import { SupervisionCommitteeMemberInput, SupervisionDocument } from './documents.models';
import { SupervisionTerms } from './settings.models';

/** فرع الإشراف الهندسي — التعاقد: العملية وعروضها ومحاضر فضها وترسيتها وتظلماتها، وبطاقات التحقق (نسخة من DTOs الباكاند EngineeringSupervision) */

// ─────────── العملية ───────────

export interface SupervisionTenderItem {
  boqItemId: number;
  /** نسخة جدول الكميات التي هو منها */
  boqVersion: number;
  sortOrder: number;
  code: string;
  description: string;
  unit: string;
  /** المطروح، وكمية البند في الجدول */
  quantity: number;
  boqQuantity: number;
  /** لمن يملك رؤية الأسعار التقديرية وحده */
  estimatedUnitPrice: number | null;
}

export interface SupervisionTenderCriterion {
  /** 0 في القيم الافتراضية */
  id: number;
  phase: number;
  phaseName: string;
  title: string;
  maxScore: number;
  /** صفر فيه يستبعد العرض */
  isMandatory: boolean;
}

/** وثيقة من وثائق العملية: محضر جلسة (62) أو كتاب ترسية (63) أو إخطارها (64) */
export interface SupervisionTenderPaper {
  documentId: number;
  kind: number;
  kindName: string;
  /** للمحضر: 1 الوثائق، 2 الفني، 3 المالي */
  phase: number | null;
  phaseName: string | null;
  number: string;
  documentDate: string;
  status: number;
  statusName: string;
}

/** عملية تعاقد. البنود والمعايير والعروض والوثائق والتنبيهات في التفاصيل فقط */
export interface SupervisionTender {
  id: number;
  number: string;
  title: string;
  path: number;
  pathName: string;
  status: number;
  statusName: string;
  projectId: number;
  projectCode: string;
  projectName: string;
  projectStatus: number;
  branchId: number;
  requestingParty: string;
  justification: string | null;
  budgetLine: string | null;
  reservationNumber: string | null;
  reservedAmount: number | null;
  currency: number;
  currencyName: string;
  /** لمن يملك رؤية الأسعار التقديرية وحده */
  estimatedValue: number | null;
  /** لمن يملك رؤيته أو تحديده وحده؛ وhasSecretValue يراها الجميع بلا رقمه */
  secretValue: number | null;
  hasSecretValue: boolean;
  maxDurationDays: number;
  /** 0 = بلا تأمين */
  initialGuaranteeAmount: number;
  offerValidityDays: number;
  terms: SupervisionTerms;
  paymentTerms: string | null;
  /** نطاق الأعمال: يُطبع في الإعلان ويُنسخ إلى العقد */
  scope: string | null;
  /** جهة الاستفسار ورقمها */
  inquiryContact: string | null;
  /** منذ متى اكتمل طلب المسودة؛ null = ناقص عند من أعدّه */
  readyAt: string | null;
  /** أقل مدة إعلان في إعدادات الفرع (0 للمباشر) — في التفاصيل فقط */
  minAnnouncementDays: number | null;
  docsPassScore: number;
  technicalPassScore: number | null;
  technicalWeightPercent: number | null;
  announcementNumber: string | null;
  opensAt: string | null;
  closesAt: string | null;
  receivingPlace: string | null;
  shortPeriodReason: string | null;
  /** يبقى العارضون ملتزمين بعروضهم حتى هذا اليوم */
  offersValidUntil: string | null;
  objectionEndsOn: string | null;
  /** مهلة الفائز لاستكمال التعاقد */
  awardDeadline: string | null;
  /** سبب الفشل أو الإلغاء */
  closingReason: string | null;
  /** ترتيب الطرح (2 = أُعيد طرحها مرة) */
  attempt: number;
  previousTenderId: number | null;
  previousTenderNumber: string | null;
  nextTenderId: number | null;
  nextTenderNumber: string | null;
  bidsCount: number;
  /** عروض ما زالت تنافس (أو حُسمت بالترسية) */
  validBidsCount: number;
  pendingComplaintsCount: number;
  attachmentsCount: number;
  /** تصنيف سبب الفشل أو الإلغاء */
  closingCause: number | null;
  closingCauseName: string | null;
  /** منذ متى هي في حالتها */
  statusSince: string;
  /** الفائز وقيمة الترسية بعد اعتماد كتابها */
  winnerName: string | null;
  awardedValue: number | null;
  /** العقد القائم الذي أُنشئ منها */
  contractId: number | null;
  contractNumber: string | null;
  contractStatus: number | null;
  contractStatusName: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  /** يتغير مع كل تغيير في العروض والمحاضر أيضاً */
  rowVersion: string;
  items: SupervisionTenderItem[];
  criteria: SupervisionTenderCriterion[];
  /** بترتيب استلامها، ومعها رتبتها بعد إدخال الأسعار */
  bids: SupervisionBid[];
  papers: SupervisionTenderPaper[];
  warnings: string[];
  /** ما ينقص المسودة لاعتمادها (null = مكتملة أو ليست مسودة) */
  approvalProblem: string | null;
  canEdit: boolean;
  canDelete: boolean;
  canAttach: boolean;
  canApprove: boolean;
  canReturnToDraft: boolean;
  canAnnounce: boolean;
  canExtend: boolean;
  canSetSecretValue: boolean;
  canReceiveBids: boolean;
  canStartOpening: boolean;
  /** انتهت مهلة الاعتراض: يُفتح المالي */
  canOpenFinancial: boolean;
  /** المرحلة التي يُضاف محضر جلستها الآن (1 الوثائق، 2 الفني، 3 المالي)؛ null = لا شيء أو لا صلاحية */
  canAddSession: number | null;
  canAddAward: boolean;
  canAddNotice: boolean;
  canCreateContract: boolean;
  canFail: boolean;
  canCancel: boolean;
  canRecordWinnerWithdrawal: boolean;
  canRetender: boolean;
  canAddComplaint: boolean;
}

export interface SupervisionTenderFilter {
  /** رقم العملية أو موضوعها أو رقم الإعلان أو كود المشروع أو اسمه */
  search?: string | null;
  status?: number | null;
  path?: number | null;
  /** ما لم ينتهِ أمره: من المسودة إلى الترسية */
  active?: boolean | null;
  branchId?: number | null;
  projectId?: number | null;
  /** عمليات قدّم فيها هذا المقاول عرضاً */
  contractorId?: number | null;
  page?: number | null;
  pageSize?: number | null;
}

/** ما يبدأ به طلب تعاقد جديد لمشروع في مسار */
export interface SupervisionTenderDefaults {
  offerValidityDays: number;
  docsPassScore: number;
  technicalPassScore: number | null;
  technicalWeightPercent: number | null;
  /** أقل مدة إعلان بلا قرار معلل؛ 0 للمباشر */
  minAnnouncementDays: number;
  terms: SupervisionTerms;
  criteria: SupervisionTenderCriterion[];
  /** يُضاف عند الحاجة: المعدات والآليات */
  optionalCriteria: SupervisionTenderCriterion[];
}

export interface SupervisionTenderItemInput {
  boqItemId: number;
  /** المطروح منه: كله أو جزء */
  quantity: number;
}

export interface SupervisionTenderCriterionInput {
  /** 1 الوثائق، 2 الفني (للمسار 3) */
  phase: number;
  title: string;
  maxScore: number;
  isMandatory: boolean;
}

/** طلب تعاقد (مسودة) */
export interface SupervisionTenderInput {
  /** عند الإضافة فقط */
  projectId: number;
  title: string;
  /** 1 مباشر أو تراضٍ، 2 مناقصة أو عروض أسعار بمغلفين، 3 متعدد المراحل بثلاثة مغلفات */
  path: number;
  requestingParty: string;
  /** يلزم لاعتماد المسار 1 */
  justification?: string | null;
  /** يلزمان لاعتماد المسارين 2 و3 */
  budgetLine?: string | null;
  reservationNumber?: string | null;
  reservedAmount?: number | null;
  currency: number;
  /** يُهمل ممن لا يملك رؤية الأسعار التقديرية */
  estimatedValue?: number | null;
  maxDurationDays: number;
  /** 0 = بلا تأمين */
  initialGuaranteeAmount: number;
  offerValidityDays?: number | null;
  terms?: SupervisionTerms | null;
  paymentTerms?: string | null;
  /** يُرسلان في التعديل دائماً، وإلا مسحهما الحفظ */
  scope?: string | null;
  inquiryContact?: string | null;
  docsPassScore?: number | null;
  technicalPassScore?: number | null;
  technicalWeightPercent?: number | null;
  /** من النسخة المعمول بها من جدول الكميات؛ فارغة = عرض بسعر إجمالي، وnull عند التعديل = بلا تغيير */
  items?: SupervisionTenderItemInput[] | null;
  /** null عند الإضافة = المعايير المبدئية، وعند التعديل = بلا تغيير */
  criteria?: SupervisionTenderCriterionInput[] | null;
  rowVersion?: string | null;
}

/** الإعلان (أو طلب عروض الأسعار): يبدأ استلام العروض */
export interface SupervisionTenderAnnounceInput {
  announcementNumber?: string | null;
  opensAt: string;
  closesAt: string;
  receivingPlace?: string | null;
  /** غيابه = يبقى كما في الطلب، والنص الفارغ يمسحه */
  inquiryContact?: string | null;
  /** القرار المعلل بمدة أقصر من الإعدادات */
  shortPeriodReason?: string | null;
  rowVersion?: string | null;
}

export interface SupervisionTenderExtendInput {
  /** بعد الحالية */
  closesAt: string;
  reason: string;
  rowVersion?: string | null;
}

export interface SupervisionTenderSecretValueInput {
  /** بعملة العملية؛ null = يُمسح */
  value: number | null;
  rowVersion?: string | null;
}

// ─────────── العروض ───────────

/** معيار من معايير العملية وعلامة العرض فيه (null = لم يُقيَّم) */
export interface SupervisionBidScore {
  criterionId: number;
  phase: number;
  phaseName: string;
  title: string;
  maxScore: number;
  isMandatory: boolean;
  score: number | null;
  note: string | null;
}

/** بند في بطاقة تحقق وإجابته */
export interface SupervisionChecklistAnswer {
  itemId: number;
  text: string;
  /** null = لم يُفحص */
  isAvailable: boolean | null;
  note: string | null;
}

/** بند مطروح وسعره في العرض (null = بلا سعر) */
export interface SupervisionBidPrice {
  boqItemId: number;
  code: string;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number | null;
  total: number | null;
}

/** عرض مقاول. العلامات والأسعار الإفرادية وبطاقة المتطلبات في التفاصيل فقط */
export interface SupervisionBid {
  id: number;
  tenderId: number;
  tenderNumber: string;
  tenderTitle: string;
  tenderStatus: number;
  contractorId: number;
  contractorName: string;
  contractorCompany: string | null;
  /** تسلسله في سجل الاستلام */
  sequence: number;
  receivedAt: string;
  deliveredBy: string | null;
  receivedByName: string;
  notes: string | null;
  status: number;
  statusName: string;
  /** سبب الاستبعاد أو الرسوب أو الانسحاب */
  exclusionReason: string | null;
  docsScore: number | null;
  technicalScore: number | null;
  price: number | null;
  durationDays: number | null;
  offerNotes: string | null;
  /** مجموع أسعار بنوده؛ null = بلا أسعار بنود */
  itemsTotal: number | null;
  /** 1 = الأول، والمتساويان برتبة واحدة */
  rank: number | null;
  /** العلامة الفنية من مئة، والمالية (أقل سعر ÷ سعره × 100)، والنتيجة الموزونة (المسار 3 وحده) */
  technicalPercent: number | null;
  financialPercent: number | null;
  finalPercent: number | null;
  /** سعره % من السعر السري ومن الكلفة التقديرية (لمن يراهما) */
  percentOfSecret: number | null;
  percentOfEstimate: number | null;
  /** التأمين الأولي المحجوز بعملة العملية، ومعفى منه */
  guaranteeHeld: number;
  guaranteeExempt: boolean;
  guaranteesCount: number;
  attachmentsCount: number;
  warnings: string[];
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  scores: SupervisionBidScore[];
  checklist: SupervisionChecklistAnswer[];
  prices: SupervisionBidPrice[];
  canEdit: boolean;
  canDelete: boolean;
  canWithdraw: boolean;
  canUndoWithdraw: boolean;
  canEvaluateDocuments: boolean;
  canEvaluateTechnical: boolean;
  canEnterPrice: boolean;
  canAttach: boolean;
  canAddGuarantee: boolean;
}

/** سطر في سجل استلام الأوراق */
export interface SupervisionBidInput {
  /** عند الإضافة فقط */
  tenderId: number;
  contractorId: number;
  /** ضمن مدة التقديم؛ فارغ عند الإضافة = الآن */
  receivedAt?: string | null;
  /** من سلّمه باليد */
  deliveredBy?: string | null;
  notes?: string | null;
  rowVersion?: string | null;
}

export interface SupervisionBidWithdrawInput {
  /** true انسحب، false تراجع عن تسجيل انسحابه */
  withdraw: boolean;
  /** إلزامي مع الانسحاب */
  reason?: string | null;
  rowVersion?: string | null;
}

export interface SupervisionChecklistAnswerInput {
  itemId: number;
  isAvailable: boolean;
  note?: string | null;
}

/** تقييم مغلف (الوثائق أو الفني): النتيجة يحسبها الخادم */
export interface SupervisionBidEvaluationInput {
  /** تلزم كلها ما لم تستبعده اللجنة بسبب */
  scores: { criterionId: number; score: number; note?: string | null }[];
  /** تستبعده اللجنة ولو بلغت علامته الحد */
  exclusionReason?: string | null;
  /** للوثائق: بطاقة متطلبات المقاول؛ null = بلا تغيير */
  answers?: SupervisionChecklistAnswerInput[] | null;
  rowVersion?: string | null;
}

/** المغلف المالي لعرض. نموذج فارغ كله يمسح السعر */
export interface SupervisionBidPriceInput {
  /** فارغ مع أسعار البنود = مجموعها */
  price?: number | null;
  durationDays?: number | null;
  offerNotes?: string | null;
  /** كلها أو لا شيء؛ null = بلا تغيير */
  items?: { boqItemId: number; unitPrice: number }[] | null;
  rowVersion?: string | null;
}

// ─────────── المحاضر والترسية ───────────

/** محضر جلسة فض (62): رأس الوثيقة (وفي members لجنتها ومعها المتممون) وجدول نتائج عروضها */
export interface SupervisionTenderSession {
  document: SupervisionDocument;
  /** عملة أسعار عروضها */
  currency: number;
  currencyName: string;
  phase: number;
  phaseName: string;
  /** قرار تشكيل اللجنة ومدته */
  committeeDocumentId: number;
  committeeNumber: string;
  committeeDate: string;
  committeeValidUntil: string | null;
  committeeStatus: number;
  committeeStatusName: string;
  heldAt: string;
  place: string | null;
  observerName: string | null;
  countMatches: boolean;
  noBanned: boolean;
  noKinship: boolean;
  /** إقرارا المالية: فُضّت بالتسلسل وأشّر رئيس اللجنة، وتحققت من الحسابات. null = لم تُسأل، ومنها الوثائق والفني */
  openedInOrder: boolean | null;
  pricesVerified: boolean | null;
  /** للمالية: الموصى به؛ فارغ = توصي بإعلان الفشل */
  recommendedBidId: number | null;
  recommendedName: string | null;
  isUnanimous: boolean | null;
  /** في التفاصيل فقط */
  bids: SupervisionBid[];
}

export interface SupervisionTenderSessionInput {
  /** عند الإضافة فقط */
  tenderId: number;
  paperNumber?: string | null;
  documentDate: string;
  /** يلزم حين لا تقرّ اللجنة ببند، وحين توصي بإعلان الفشل */
  summary?: string | null;
  /** null عند الإضافة = آخر قرار سارٍ يوم الجلسة، وعند التعديل = بلا تغيير */
  committeeDocumentId?: number | null;
  heldAt: string;
  place?: string | null;
  /** المراقب من خارج اللجنة */
  observerName?: string | null;
  countMatches: boolean;
  noBanned: boolean;
  noKinship: boolean;
  /** يُرسلان دائماً: طلب بلاهما يمحو المحفوظ */
  openedInOrder: boolean | null;
  pricesVerified: boolean | null;
  recommendedBidId?: number | null;
  /** للمالية: true بالإجماع، false بالأغلبية */
  isUnanimous?: boolean | null;
  /** المتممون لهذه الجلسة وحدها (role = 4)؛ null = بلا تغيير */
  members?: SupervisionCommitteeMemberInput[] | null;
  rowVersion?: string | null;
}

/** كتاب اعتماد الترسية (63)، وفي members لجنة الجلسة المالية التي توقّعه */
export interface SupervisionTenderAward {
  document: SupervisionDocument;
  /** محضر الجلسة المالية الذي يعتمده */
  sessionDocumentId: number;
  sessionNumber: string;
  sessionHeldAt: string;
  bidId: number;
  winnerName: string;
  winnerCompany: string | null;
  /** سعر العرض ومدته كما قُدّما */
  offerPrice: number | null;
  offerDurationDays: number | null;
  /** أوصى به محضر الجلسة */
  isRecommended: boolean;
  reserveBidId: number | null;
  reserveName: string | null;
  value: number;
  durationDays: number;
  currency: number;
  currencyName: string;
}

export interface SupervisionTenderAwardInput {
  /** عند الإضافة فقط */
  tenderId: number;
  paperNumber?: string | null;
  documentDate: string;
  /** يلزم لفائز غير الموصى به */
  summary?: string | null;
  bidId?: number | null;
  /** الاحتياط إن اعتذر الفائز */
  reserveBidId?: number | null;
  /** سعر العرض أو أقل منه بالتفاوض؛ null = سعر العرض */
  value?: number | null;
  /** null = مدة العرض */
  durationDays?: number | null;
  rowVersion?: string | null;
}

// ─────────── التظلمات ───────────

export interface SupervisionComplaint {
  id: number;
  tenderId: number;
  tenderNumber: string;
  tenderTitle: string;
  projectId: number;
  projectCode: string;
  projectStatus: number;
  branchId: number;
  contractorId: number;
  contractorName: string;
  filedAt: string;
  text: string;
  decision: number;
  decisionName: string;
  decisionNote: string | null;
  decidedAt: string | null;
  decidedByName: string | null;
  createdByName: string;
  createdAt: string;
  rowVersion: string;
  canEdit: boolean;
  canDelete: boolean;
  /** البت فيه، أو التراجع عن القرار */
  canDecide: boolean;
}

export interface SupervisionComplaintFilter {
  /** نص التظلم أو المقاول أو رقم العملية أو موضوعها */
  search?: string | null;
  decision?: number | null;
  branchId?: number | null;
  projectId?: number | null;
  tenderId?: number | null;
  contractorId?: number | null;
  page?: number | null;
  pageSize?: number | null;
}

export interface SupervisionComplaintInput {
  /** عند الإضافة فقط: العملية، ومقاول قدّم فيها عرضاً */
  tenderId: number;
  contractorId: number;
  filedAt: string;
  text: string;
  rowVersion?: string | null;
}

export interface SupervisionComplaintDecisionInput {
  /** 2 مقبول، 3 مرفوض، 1 تراجع عن القرار */
  decision: number;
  note: string;
  /** يلزم مع 2 و3 */
  decidedAt?: string | null;
  rowVersion?: string | null;
}

// ─────────── بطاقة التحقق قبل توقيع العقد ───────────

export interface SupervisionContractChecklist {
  contractId: number;
  items: SupervisionChecklistAnswer[];
  /** غير متوفرة أو لم تُفحص */
  missing: number;
  /** إصدار العقد */
  rowVersion: string;
  canEdit: boolean;
}

export interface SupervisionContractChecklistInput {
  /** الإجابات كلها: ما غاب عنها يعود «لم يُفحص» */
  answers: SupervisionChecklistAnswerInput[];
  rowVersion?: string | null;
}
