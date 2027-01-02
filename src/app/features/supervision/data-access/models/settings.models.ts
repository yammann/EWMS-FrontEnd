import { SupervisionContractorWarnings } from './change-limit.models';

/** فرع الإشراف الهندسي — الشروط والمهل، الأفرع التنفيذية، والمقاولون (نسخة من DTOs الباكاند EngineeringSupervision) */

/** الشروط المالية والمدد (النسب مئوية: 1 = ‎1%). الشكل نفسه في إعدادات الفرع وفي العقد، إدخالاً وعرضاً. penaltyDoublesEveryDays فارغ = لا تتضاعف الغرامة؛ maxDelayDays فارغ = بلا حد. */
export interface SupervisionTerms {
  dailyPenaltyPercent: number;
  penaltyDoublesEveryDays: number | null;
  penaltyCapPercent: number;
  maxDelayDays: number | null;
  finalGuaranteePercent: number;
  retentionPercent: number;
  changeLimitPercent: number;
  warrantyMonths: number;
}

/** ما تبدأ به كل عملية تعاقد جديدة في الفرع؛ وما أُعلن لا يتغير بتغييرها */
export interface SupervisionContractingSettings {
  /** أقل مدة إعلان؛ الأقصر منها بقرار معلل */
  minAnnouncementDays: number;
  /** التزام العارض بعرضه بعد انتهاء التقديم */
  offerValidityDays: number;
  /** حد النجاح من مجموع علامات الوثائق، ومن مجموع علامات المغلف الفني */
  docsPassScore: number;
  technicalPassScore: number;
  /** وزن العلامة الفنية % في المسار متعدد المراحل، والباقي للمالية */
  technicalWeightPercent: number;
  /** بين النتائج الفنية وفتح المالي؛ 0 = بلا مهلة */
  objectionDays: number;
  committeeValidityMonths: number;
  /** مهلة إنجاز كل خطوة في التعاقد؛ ما زاد عليها متأخر في المتابعة، للعمليات القائمة أيضاً */
  stepTargetDays: number;
}

export interface SupervisionSettings {
  branchId: number;
  branchName: string;
  /** false = لم يحفظ الفرع إعداداته بعد وهذه القيم الافتراضية */
  isSaved: boolean;
  terms: SupervisionTerms;
  /** ينبّه بعد كم يوماً بلا تحديث على مشروع جارٍ */
  staleProjectDays: number;
  /** مهلة إدخال نتائج الزيارة بعد العودة، ثم يُذكَّر بها */
  visitEntryDays: number;
  /** مهلة بدء المقاول بالعمل بعد المباشرة */
  contractorStartDays: number;
  guaranteeFirstAlertDays: number;
  guaranteeSecondAlertDays: number;
  contracting: SupervisionContractingSettings;
  updatedByName: string | null;
  updatedAt: string | null;
  rowVersion: string | null;
  canEdit: boolean;
}

export interface SupervisionSettingsInput {
  /** لنظرة المؤسسة فقط؛ غيرها يعدّل إعدادات فرعه */
  branchId?: number | null;
  terms: SupervisionTerms;
  staleProjectDays: number;
  visitEntryDays: number;
  contractorStartDays: number;
  guaranteeFirstAlertDays: number;
  guaranteeSecondAlertDays: number;
  /** فارغ = تبقى كما هي */
  contracting?: SupervisionContractingSettings | null;
  /** فارغ في أول حفظ (isSaved = false) */
  rowVersion?: string | null;
}

export interface SupervisionExecutingBranch {
  id: number;
  branchId: number;
  branchName: string;
  name: string;
  isActive: boolean;
  projectsCount: number;
  rowVersion: string;
  canEdit: boolean;
  /** غير مستعمل في أي مشروع؛ المستعمل يُعطَّل */
  canDelete: boolean;
}

export interface SupervisionExecutingBranchInput {
  /** عند الإضافة ولنظرة المؤسسة فقط؛ لا يتغيّر بالتعديل */
  branchId?: number | null;
  name: string;
  isActive: boolean;
  rowVersion?: string | null;
}

export interface SupervisionContractor {
  id: number;
  kind: number;
  kindName: string;
  name: string;
  companyName: string | null;
  /** إنذاراته المعتمدة من كل الأفرع، لمن يملك عرض الإنذارات؛ null = لا إنذار أو لا صلاحية */
  warningLetters: SupervisionContractorWarnings | null;
  nationalId: string | null;
  phone: string | null;
  address: string | null;
  specialty: string | null;
  commercialRegister: string | null;
  commercialRegisterExpiry: string | null;
  unionMembership: string | null;
  unionMembershipExpiry: string | null;
  financialCapacityUsd: number | null;
  status: number;
  statusName: string;
  statusReason: string | null;
  statusDecisionNumber: string | null;
  statusDecisionDate: string | null;
  /** آخر يوم في الإيقاف أو الحرمان؛ بعده يصير مؤهلاً من جديد (isEligible) ولو بقيت الحالة */
  statusUntil: string | null;
  /** يُتعاقد معه اليوم */
  isEligible: boolean;
  warnings: string[];
  /** من بطاقات تقييمه المؤرشفة؛ null = لا بطاقات، أو لا صلاحية لعرض التقييمات */
  rating: SupervisionContractorRating | null;
  notes: string | null;
  /** كل عقوده في كل الأفرع، والقائم منها (غير المنتهي) */
  contractsCount: number;
  openContractsCount: number;
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  canEdit: boolean;
  canDelete: boolean;
  canChangeStatus: boolean;
}

export interface SupervisionContractorRating {
  count: number;
  averagePercent: number;
  averageGradeName: string;
  /** آخر بطاقة مؤرشفة بتاريخها */
  lastDate: string;
  lastGradeName: string;
  lastRecommendationName: string;
}

/** مقاول في قائمة الاختيار: بلا رقم وطني ولا هاتف. غير المؤهل يظهر بسببه ولا يُختار */
export interface SupervisionContractorBrief {
  id: number;
  name: string;
  companyName: string | null;
  /** إنذاراته المعتمدة من كل الأفرع، لمن يملك عرض الإنذارات؛ null = لا إنذار أو لا صلاحية */
  warningLetters: SupervisionContractorWarnings | null;
  kind: number;
  kindName: string;
  status: number;
  statusName: string;
  statusReason: string | null;
  statusUntil: string | null;
  isEligible: boolean;
  /** تنبيهات لا تمنع: وثائق منتهية */
  warnings: string[];
}

export interface SupervisionContractorFilter {
  /** الاسم أو الشركة أو الرقم الوطني أو السجل أو الهاتف */
  search?: string | null;
  kind?: number | null;
  status?: number | null;
  page?: number | null;
  pageSize?: number | null;
}

/** بيانات المقاول؛ حالته (إيقاف، حرمان) تتغيّر بعمليتها وحدها */
export interface SupervisionContractorInput {
  /** 1 مقاول، 2 استشاري، 3 مزوّد */
  kind: number;
  name: string;
  companyName?: string | null;
  nationalId?: string | null;
  phone?: string | null;
  address?: string | null;
  specialty?: string | null;
  commercialRegister?: string | null;
  commercialRegisterExpiry?: string | null;
  unionMembership?: string | null;
  unionMembershipExpiry?: string | null;
  financialCapacityUsd?: number | null;
  notes?: string | null;
  rowVersion?: string | null;
}

export interface SupervisionContractorStatusInput {
  /** 1 نشط (إعادة تفعيل)، 2 موقوف، 3 محروم من التعاقد */
  status: number;
  /** إلزامي للإيقاف والحرمان */
  reason?: string | null;
  decisionNumber?: string | null;
  decisionDate?: string | null;
  /** آخر يوم في الإيقاف أو الحرمان؛ فارغ = حتى إشعار آخر */
  until?: string | null;
  rowVersion?: string | null;
}
