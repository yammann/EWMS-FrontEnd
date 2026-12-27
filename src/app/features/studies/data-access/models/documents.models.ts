/** فرع الدراسات المركزية — المستندات (من studies.models.ts؛ التعليق الشارح للنسخة هناك) */
import { StudyApproval, StudyChain } from './chain.models';
import { StudyDocumentStatus } from './enums.models';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { StudyDiwanStage } from './diwan.models';

/** رقم الطلب الشفهي إلى أن يصل كتابه الرسمي (StudyRules.VerbalRequestNumber) */
export const VERBAL_REQUEST_NUMBER = 'XXX';
/** XXX (بأي حالة أحرف) محجوز للطلب الشفهي فلا يُقبل رقماً رسمياً */
export const notVerbalPlaceholder = (c: AbstractControl<string | null>): ValidationErrors | null =>
  (c.value ?? '').trim().toUpperCase() === VERBAL_REQUEST_NUMBER ? { verbalNumber: true } : null;

export interface StudyDocumentFilter {
  status?: StudyDocumentStatus | null;
  search?: string | null;
  branchId?: number | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  pageSize?: number;
}

/** فلاتر قائمة المشاريع (status = حالة المشروع 1 جارٍ … 4 ملغى) */
export interface StudyProjectFilter {
  status?: number | null;
  search?: string | null;
  branchId?: number | null;
  /** البدء المخطط للمشروع بين from وto (yyyy-MM-dd) */
  from?: string | null;
  to?: string | null;
  /** فرع دراسة واحد: المركزية أو فرع جغرافي (الوسطى، الجنوبية…) */
  studyBranchId?: number | null;
  /** مشاريع موقع واحد من سجل المواقع (لنافذة «دراسات الموقع» على الخريطة) */
  siteId?: number | null;
  /** خطوة ضبط الجودة (2 = بانتظار ضبط الجودة: قائمة عمل قسم الجودة) */
  qualityPhase?: number | null;
  page?: number;
  pageSize?: number;
}

/** موظف في «من يوقّع أو يصدر التالي»: الاسم والقسم والمسمّى فقط (المدير العام لا يظهر أبداً) */
export interface StudyPerson {
  id: number;
  fullName: string;
  departmentId?: number | null;
  departmentName: string | null;
  jobTitle: string | null;
}

/** الحقول والأعلام المشتركة لكل مستند */
export interface StudyDocumentBase {
  status: StudyDocumentStatus;
  statusName: string;
  createdByUserId: number;
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  canEdit: boolean;
  canDelete: boolean;
  /** يُرسل للاعتماد (أو يُسجَّل نهائياً للطلب) */
  canSubmit: boolean;
  canCancel: boolean;
  /** في التفاصيل فقط */
  chain: StudyChain | null;
  approvals: StudyApproval[];
  /** من يوقّع الآن (بانتظار الاعتماد) وعددهم الكلي؛ null = لا ينطبق، وقائمة فارغة = لا أحد يملك صلاحية الصفة */
  nextSigners?: StudyPerson[] | null;
  nextSignersTotal?: number;
  /** من يصدر المستند التالي (معتمد ولم يصدر) وعددهم الكلي؛ null = لا ينطبق، وقائمة فارغة = لا أحد يملك صلاحية الإصدار */
  nextIssuers?: StudyPerson[] | null;
  nextIssuersTotal?: number;
}

/** طلب تجهيز الدراسة — رقمه يُدخل يدوياً من الديوان المركزي */
export interface StudyRequest extends StudyDocumentBase {
  id: number;
  requestNumber: string;
  requestDate: string;
  urgency: number;
  urgencyName: string;
  /** حقل قديم للبيانات السابقة؛ رقم الطلب المعتمد هو requestNumber */
  diwanRequestNumber: string | null;
  ministryArchiveNumber: string | null;
  ministryArchiveDate: string | null;
  adminArchiveNumber: string | null;
  adminArchiveDate: string | null;
  beneficiaryArchiveNumber: string | null;
  addedDate: string | null;
  entityCode: string | null;
  mainBeneficiaryId: number | null;
  mainBeneficiary: string;
  /** اسم الجهة الفرعية وقت اختيارها؛ subBeneficiaryId = null مع اسم = نص قديم سبق جدول الجهات الفرعية */
  subBeneficiaryId?: number | null;
  subBeneficiary: string | null;
  governorateCode: string;
  governorateName: string;
  area: string | null;
  cityOrVillage: string | null;
  propertyNature: string | null;
  workType: number;
  workTypeName: string;
  followerName: string | null;
  followerPhone: string | null;
  notes: string | null;
  siteId: number | null;
  siteName: string | null;
  branchId: number;
  branchName: string;
  studyBranchId: number;
  studyBranchName: string;
  track: number;
  canCreateAssignment: boolean;
  /** طلب شفهي: requestNumber = XXX إلى أن يُسجَّل رقمه الرسمي */
  isVerbal?: boolean;
  /** طلب شفهي غير ملغى: «تسجيل الرقم الرسمي» */
  canSetOfficialNumber?: boolean;
}
export interface StudyRequestInput {
  requestNumber: string;
  requestDate: string;
  urgency: number;
  diwanRequestNumber?: string | null;
  /** شفهي: يتجاهل الخادم requestNumber ويحفظ XXX */
  isVerbal: boolean;
  ministryArchiveNumber?: string | null;
  ministryArchiveDate?: string | null;
  adminArchiveNumber?: string | null;
  adminArchiveDate?: string | null;
  beneficiaryArchiveNumber?: string | null;
  addedDate?: string | null;
  entityCode?: string | null;
  mainBeneficiaryId: number;
  mainBeneficiary: string;
  /** من StudyLookups/SubBeneficiaries وتتبع mainBeneficiaryId؛ الخادم يأخذ الاسم منها */
  subBeneficiaryId?: number | null;
  /** للتوافق: نص قديم بلا جهة يبقى إن أُعيد كما هو، وغير ذلك يتجاهله الخادم */
  subBeneficiary?: string | null;
  governorateCode: string;
  area?: string | null;
  cityOrVillage?: string | null;
  propertyNature?: string | null;
  workType: number;
  followerName?: string | null;
  followerPhone?: string | null;
  notes?: string | null;
  siteId?: number | null;
  /** فرع الدراسة (إلزامي): يحدد مسار الدراسة، ومنه يأخذ الخادم فرع الطلب في النظام */
  studyBranchId: number;
  rowVersion?: string | null;
}

/** التكليف الداخلي (IPA) */
export interface StudyAssignment extends StudyDocumentBase {
  id: number;
  requestId: number;
  requestNumber: string;
  mainBeneficiary: string;
  subBeneficiary?: string | null;
  branchId: number;
  branchName: string;
  followingDepartmentId: number;
  followingDepartmentName: string;
  assignmentNumber: string;
  assignmentDate: string;
  projectCode: string | null;
  /** الميزانية المرصودة للجهة المستفيدة (2026-12-10). «الميزانية المخصصة» حُذفت من الواجهة (قرار المستخدم 2026-12-19) */
  beneficiaryBudget?: number | null;
  scopeSummary: string;
  needsTechnicalEvaluation: boolean;
  needsResourceEstimate: boolean;
  needsPreliminaryBudget: boolean;
  needsFinalRecommendation: boolean;
  referralDate: string;
  responseDeadline: string;
  priority: number;
  priorityName: string;
  canCreateResponse: boolean;
}
export interface StudyAssignmentInput {
  requestId: number;
  followingDepartmentId: number;
  assignmentDate: string;
  adminArchiveNumber?: string;
  beneficiaryBudget?: number | null;
  scopeSummary: string;
  needsTechnicalEvaluation: boolean;
  needsResourceEstimate: boolean;
  needsPreliminaryBudget: boolean;
  needsFinalRecommendation: boolean;
  referralDate: string;
  responseDeadline: string;
  priority: number;
  rowVersion?: string | null;
}

/** مبنى: area مساحة المبنى الواحد، وtotalArea = المساحة × التكرار (يحسبها الخادم) */
export interface ResponseBuildingDetail {
  code: string;
  function: string;
  area: number;
  repetitions?: number;
  note?: string | null;
  totalArea?: number;
}
/** سطر نوع بناء: buildingCount عدد أسطر التفاصيل، وtotalRepetitions عدد المباني الفعلي، والمساحة كاملة مع التكرار */
export interface ResponseBuilding {
  buildingType: number;
  buildingTypeName: string;
  buildingCount: number;
  buildingsArea: number;
  totalRepetitions?: number;
  details?: ResponseBuildingDetail[];
}
/** total = الكمية × سعر الوحدة × التكرار */
export interface ResponseCostItem {
  id: number;
  sortOrder: number;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  repetitions?: number;
  total: number;
}
export interface ResponseStaff {
  disciplineId: number;
  disciplineName: string;
  staffCount: number;
}
export interface StudyItem {
  id: number;
  item: string;
  quantity: number;
  note: string | null;
}

/** إشعار الرد على التكليف */
export interface StudyResponse extends StudyDocumentBase {
  id: number;
  assignmentId: number;
  assignmentNumber: string;
  projectCode: string | null;
  requestId: number;
  branchId: number;
  branchName: string;
  followingDepartmentId: number;
  followingDepartmentName: string;
  responseDate: string;
  proposedManagerUserId: number | null;
  proposedManagerName: string | null;
  /** مدير مقترح من خارج النظام (utils/external-manager): proposedManagerUserId عندها null */
  proposedExternalManagerName?: string | null;
  recommendation: number;
  recommendationName: string;
  requiredDays: number | null;
  /** المدة اللازمة لإعداد الدراسة بتقدير مكتب التخطيط (2026-12-10): حقل منفصل عن requiredDays، اختياري لا يمنع التوقيع */
  planningOfficeDays?: number | null;
  /** يملك SetStudyPlanningOfficeDuration ونافذة جزء التخطيط مفتوحة (في التفاصيل فقط) */
  canEditPlanningOfficeDays?: boolean;
  /** RSP-yy-nnnn */
  responseNumber: string;
  siteArea: number | null;
  siteNote?: string | null;
  initialCost: number | null;
  costsInUsd: boolean;
  usdToSypRate: number | null;
  /** مجموع جدول البنود (يحسبه الخادم) */
  totalCost: number;
  buildings: ResponseBuilding[];
  costItems: ResponseCostItem[];
  staffEstimates: ResponseStaff[];
  logisticItems: StudyItem[];
  /** جزء القسم المتابع: مسودة أو مرفوض، لموظفي قسم التكليف */
  canEditFollowingPart: boolean;
  /** جزء التخطيط: وقّع القسم المتابع ولم يوقّع التخطيط (في التفاصيل فقط) */
  canEditPlanningPart: boolean;
  /** الناقص من جزء القسم المتابع قبل الإرسال للاعتماد وتوقيعه (فارغة = مكتمل؛ دائماً فارغة مع «غير متاح») */
  followingPartMissing?: string[];
  /** الناقص من جزء التخطيط قبل توقيعه (فارغة = مكتمل؛ دائماً فارغة مع «غير متاح») */
  planningPartMissing?: string[];
  /** رد معتمد بلا معاملة ديوان ولا أمر بدء */
  canCreateDiwanTransaction?: boolean;
  diwanStage?: StudyDiwanStage | null;
  diwanStageName?: string | null;
  /** أثناء تعديل الرد بعد رفض مركزي فقط */
  diwanRevisionReason?: string | null;
  diwanRejectionNote?: string | null;
  mainBeneficiary?: string;
  subBeneficiary?: string | null;
}
/** جزء القسم المتابع: الجدولان يُستبدلان كاملين عند كل حفظ؛ سطر واحد لكل نوع بناء */
export interface StudyResponseInput {
  assignmentId: number;
  responseDate: string;
  proposedManagerUserId?: number | null;
  /** بديل proposedManagerUserId: اسم مدير من خارج النظام (لا يُرسل الاثنان معاً) */
  proposedExternalManagerName?: string | null;
  recommendation: number;
  siteArea?: number | null;
  siteNote?: string | null;
  initialCost?: number | null;
  costsInUsd: boolean;
  usdToSypRate: number | null;
  buildings: Omit<ResponseBuilding, 'buildingTypeName'>[];
  costItems: {
    description: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    repetitions: number;
  }[];
  rowVersion?: string | null;
}
/** جزء التخطيط وإدارة المشاريع (PUT UpdatePlanning): الكوادر والموارد اللوجستية والمدة، تُرسل كاملة */
export interface StudyResponsePlanningInput {
  requiredDays?: number | null;
  staffEstimates: { disciplineId: number; staffCount: number }[];
  logisticItems: StudyItemInput[];
  rowVersion?: string | null;
}
/** مدة مكتب التخطيط (PUT PlanningOfficeDays): 1–3650، وnull يمسحها */
export interface StudyResponsePlanningOfficeDaysInput {
  planningOfficeDays: number | null;
  rowVersion?: string | null;
}
export interface StudyItemInput {
  item: string;
  quantity: number;
  note?: string | null;
}

/**
 * كادر أمر البدء: عدد المهندسين المخصصين من كل اختصاص، بلا أسماء (قرار المستخدم 2026-12-15)،
 * بشكل تقدير الكوادر في الرد نفسه. فريق المشروع يُبنى لاحقاً من أعضائه.
 */
export type StartOrderStaff = ResponseStaff;

/** أمر بدء الدراسة (PIO) */
export interface StudyStartOrder extends StudyDocumentBase {
  id: number;
  responseId: number;
  assignmentId: number;
  assignmentNumber: string;
  projectCode: string | null;
  /** الأوامر الأقدم من معاملات الديوان بلا معاملة */
  diwanTransactionId?: number | null;
  diwanTransactionNumber?: string | null;
  requestId: number;
  branchId: number;
  branchName: string;
  competentDepartmentId: number;
  competentDepartmentName: string;
  /** null = مدير من خارج النظام، واسمه في externalManagerName (utils/external-manager) */
  projectManagerUserId: number | null;
  projectManagerName: string;
  externalManagerName?: string | null;
  orderNumber: string;
  orderDate: string;
  /** اسم المشروع الذي يُنشأ تلقائياً عند اعتماد الأمر؛ null في الأوامر الأقدم من 2026-12-20 (يلزم قبل الإرسال) */
  projectName?: string | null;
  studyStartDate: string;
  studyDeadline: string;
  /** مرتبة بالاختصاص؛ فارغة مسموحة في الفرع الجغرافي، والمركزية تحتاج عدداً > 0 قبل الإرسال */
  staff: StartOrderStaff[];
  resources: StudyItem[];
  /** معتمد بلا مشروع (تعذّر الإنشاء التلقائي أو أمر أقدم منه): الإنشاء اليدوي لمن يملك صلاحيته */
  canCreateProject: boolean;
}
export interface StudyStartOrderInput {
  /** واحد منهما فقط: موظف، أو اسم مدير من خارج النظام */
  diwanTransactionId?: number;
  competentDepartmentId: number;
  projectManagerUserId: number | null;
  externalManagerName?: string | null;
  /** ≤ 200، وإلزامي عند الإرسال للاعتماد */
  projectName?: string | null;
  orderDate: string;
  studyStartDate: string;
  studyDeadline: string;
  /** اختصاص مرة واحدة، والعدد 0–1000، و100 سطر على الأكثر */
  staff: { disciplineId: number; staffCount: number }[];
  resources: StudyItemInput[];
  rowVersion?: string | null;
}

/** أنواع المستندات الأربعة ومساراتها في الـ API */
export interface StudyDocumentKinds {
  requests: { item: StudyRequest; input: StudyRequestInput };
  assignments: { item: StudyAssignment; input: StudyAssignmentInput };
  responses: { item: StudyResponse; input: StudyResponseInput };
  startOrders: { item: StudyStartOrder; input: StudyStartOrderInput };
}
export type StudyDocumentKind = keyof StudyDocumentKinds;
export const STUDY_DOCUMENT_ROUTES: Record<StudyDocumentKind, string> = {
  requests: 'StudyRequests',
  assignments: 'StudyAssignments',
  responses: 'StudyResponses',
  startOrders: 'StudyStartOrders',
};
