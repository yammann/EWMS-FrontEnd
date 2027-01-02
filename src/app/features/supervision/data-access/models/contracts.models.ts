import { SupervisionChangeLimit, SupervisionWarningSuggestion } from './change-limit.models';
import { SupervisionTerms } from './settings.models';

/** فرع الإشراف الهندسي — العقود وبنودها ومتابعتها، والكفالات (نسخة من DTOs الباكاند EngineeringSupervision) */

/** متابعة تنفيذ العقد من وثائقه. المدة لكل من يرى العقد؛ والإنجاز المقيس وقيمته لمن يرى محاضر الحصر؛ والزيارات والملاحظات لمن يرى الزيارات (وإلا null). */
export interface SupervisionContractFollowUp {
  /** المنقضي من المدة: 100 = يوم الإنجاز التعاقدي، وأكثر = تجاوزه. يتوقف عند الانتهاء الفعلي؛ null قبل المباشرة */
  elapsedPercent: number | null;
  /** الباقي حتى الإنجاز التعاقدي لعقد قيد التنفيذ؛ null لغيره ولمن تجاوز مدته */
  daysLeft: number | null;
  /** التأخير عن الإنجاز التعاقدي: حتى اليوم لعقد قيد التنفيذ، وحتى الانتهاء الفعلي بعده */
  delayDays: number;
  /** النسبة المعروضة: المقيسة إن وُجدت، وإلا التقديرية */
  progressPercent: number | null;
  progressIsMeasured: boolean;
  /** من بنود محاضر الحصر المؤرشفة وأسعار العقد، حتى نهاية فترة آخرها */
  measuredPercent: number | null;
  measuredAt: string | null;
  /** قيمة المنفَّذ حتى ذلك التاريخ بعملة العقد */
  executedValue: number | null;
  /** الأحدث من: نسبة مكتوبة في محضر حصر، أو قدّرتها زيارة، أو 100 بكتاب انتهاء الأعمال */
  estimatedPercent: number | null;
  estimatedAt: string | null;
  lastVisitAt: string | null;
  /** أقرب زيارة مسجّلة، وإلا الموعد الذي حددته آخر زيارة (وقد يكون فات) */
  nextVisitAt: string | null;
  /** زيارات حان موعدها ولم تُدخل نتائجها */
  visitsAwaitingResults: number | null;
  /** ملاحظات مفتوحة، ومنها ما فات موعد معالجته، ومنها العاجلة */
  openFindings: number | null;
  overdueFindings: number | null;
  urgentFindings: number | null;
}

export interface SupervisionContractItem {
  id: number;
  boqItemId: number | null;
  /** نسخة جدول الكميات التي رُبط بها البند */
  boqId: number | null;
  boqVersion: number | null;
  sortOrder: number;
  code: string;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  total: number;
  /** زيادة أوامر التغيير المعتمدة ونقصها؛ وtotal من الكمية الآن. بند أضافه أمر: quantity = 0 */
  quantityChange: number;
  currentQuantity: number;
  /** كمية البند في الجدول، وما تعاقدت عليه منه عقود أخرى في المشروع */
  boqQuantity: number | null;
  otherContractsQuantity: number | null;
}

export interface SupervisionContract {
  id: number;
  projectId: number;
  projectCode: string;
  projectName: string;
  projectStatus: number;
  branchId: number;
  contractorId: number;
  contractorName: string;
  contractorCompany: string | null;
  /** عملية التعاقد التي أُنشئ من ترسيتها (مقاوله منها فلا يتغير)؛ null = أُضيف مباشرة */
  tenderId: number | null;
  tenderNumber: string | null;
  number: string | null;
  title: string;
  scope: string | null;
  status: number;
  statusName: string;
  /** منذ متى هو في حالته */
  statusSince: string;
  /** سبب الفسخ أو الإلغاء */
  closingReason: string | null;
  currency: number;
  currencyName: string;
  usdToSypRate: number | null;
  /** القيمة والمدة الأصليتان دائماً؛ والمعمول بهما current… */
  value: number;
  /** أثر أوامر التغيير المعتمدة */
  changesValue: number;
  currentValue: number;
  extensionDays: number;
  currentDurationDays: number;
  justifiedDays: number;
  /** الإنجاز بالمدة الأصلية؛ وplannedEndDate بعد التمديد */
  originalEndDate: string | null;
  changeLimit: SupervisionChangeLimit;
  canAddChange: boolean;
  canAddWarning: boolean;
  /** لمن يملك إضافة الإنذارات */
  suggestedWarnings: SupervisionWarningSuggestion[];
  contractDate: string | null;
  certifiedDate: string | null;
  durationDays: number;
  /** من أمر المباشرة وكتاب انتهاء الأعمال المؤرشفين؛ plannedEndDate = المباشرة + المدة */
  commencementDate: string | null;
  plannedEndDate: string | null;
  actualEndDate: string | null;
  warrantyStart: string | null;
  warrantyEnd: string | null;
  terms: SupervisionTerms;
  paymentTerms: string | null;
  itemsCount: number;
  /** مجموع الكمية × السعر للبنود؛ null = عقد بقيمة إجمالية بلا بنود */
  itemsTotal: number | null;
  guaranteesCount: number;
  /** مرفقات العقد نفسه (لا مرفقات كفالاته) */
  attachmentsCount: number;
  /** وثائق العقد بكل أنواعها، ومنها ما لم يُؤرشف بعد */
  documentsCount: number;
  draftDocumentsCount: number;
  /** التأمين النهائي المطلوب من قيمة العقد (0 مع الإعفاء)، والمحجوز منه بعملة العقد */
  finalGuaranteeRequired: number;
  finalGuaranteeHeld: number;
  /** سُجّل له إعفاء من التأمين النهائي (جهات القطاع العام) */
  finalGuaranteeExempt: boolean;
  followUp: SupervisionContractFollowUp;
  /** تنبيهات لا تمنع: مقاول موقوف بعد التعاقد، وثائق منتهية، قيمة لا تطابق البنود، تأمين ناقص، تأخير، تجاوز الكميات، ملاحظات متأخرة — في التفاصيل فقط */
  warnings: string[];
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  /** في التفاصيل فقط */
  items: SupervisionContractItem[];
  canEdit: boolean;
  /** إضافة مرفقات العقد: بعد التوقيع والفسخ أيضاً ما دام المشروع مفتوحاً */
  canAttach: boolean;
  canDelete: boolean;
  canSign: boolean;
  canCertify: boolean;
  canReturnToPreparation: boolean;
  canCancel: boolean;
  canTerminate: boolean;
  canAddGuarantee: boolean;
  /** عقد بالدولار غير مفسوخ ولا ملغى ومشروعه مفتوح: سعر صرفه يُكتب قبل التوقيع وبعده */
  canSetExchangeRate: boolean;
  /** أعلام الإضافة من الصلاحية وحالة المشروع ومرحلة العقد معاً */
  canAddDocument: boolean;
  /** أنواع الوثائق العامة التي يقبلها هذا العقد الآن */
  addableDocumentKinds: number[];
  canAddVisit: boolean;
  canAddQuantityReport: boolean;
  canAddMaterialReport: boolean;
}

export interface SupervisionContractFilter {
  /** رقم العقد أو موضوعه أو المقاول أو كود المشروع أو اسمه */
  search?: string | null;
  status?: number | null;
  branchId?: number | null;
  projectId?: number | null;
  /** عقود مقاول واحد (صفحة المقاول) */
  contractorId?: number | null;
  /** قيد التنفيذ وتجاوز مدته */
  delayed?: boolean | null;
  /** من تاريخ التوقيع وإليه */
  from?: string | null;
  to?: string | null;
  page?: number | null;
  pageSize?: number | null;
}

export interface SupervisionContractItemInput {
  /** فارغ = بند جديد */
  id?: number | null;
  /** أصله في جدول الكميات؛ معه يؤخذ الكود والوصف والوحدة من الجدول ويُتجاهل ما أُرسل منها */
  boqItemId?: number | null;
  code?: string | null;
  description?: string | null;
  unit?: string | null;
  quantity: number;
  unitPrice: number;
}

/** عقد قيد الإعداد. القيمة فارغة = مجموع البنود. الشروط فارغة = إعدادات الفرع عند الإنشاء، وتبقى كما هي عند التعديل. */
export interface SupervisionContractInput {
  /** عند الإنشاء فقط */
  projectId: number;
  contractorId: number;
  /** رقم العقد الرسمي — يلزم عند تسجيل التوقيع لا قبله */
  number?: string | null;
  /** موضوع العقد */
  title: string;
  scope?: string | null;
  /** 1 دولار، 2 ليرة سورية */
  currency: number;
  usdToSypRate?: number | null;
  value?: number | null;
  durationDays: number;
  terms?: SupervisionTerms | null;
  paymentTerms?: string | null;
  /** اختيارية: يُقبل عقد بقيمة إجمالية فقط */
  items: SupervisionContractItemInput[];
  rowVersion?: string | null;
}

/** تسجيل توقيع العقد: رقمه الرسمي وتاريخه */
export interface SupervisionContractSignInput {
  number?: string | null;
  contractDate: string;
  rowVersion?: string | null;
}

export interface SupervisionContractCertifyInput {
  certifiedDate: string;
  rowVersion?: string | null;
}

/** تأمين عقد، أو تأمين أولي لعرض في عملية تعاقد: بيانات الآخر فارغة */
export interface SupervisionGuarantee {
  id: number;
  contractId: number | null;
  contractNumber: string | null;
  contractTitle: string | null;
  contractStatus: number | null;
  bidId: number | null;
  bidStatus: number | null;
  tenderId: number | null;
  tenderNumber: string | null;
  tenderTitle: string | null;
  tenderStatus: number | null;
  contractorName: string;
  projectId: number;
  projectCode: string;
  projectName: string;
  projectStatus: number;
  branchId: number;
  kind: number;
  kindName: string;
  form: number;
  formName: string;
  number: string | null;
  bankName: string | null;
  amount: number;
  currency: number;
  currencyName: string;
  issueDate: string;
  expiryDate: string | null;
  /** للمحجوزة التي لها تاريخ انتهاء: الأيام الباقية (سالب = منتهية) */
  daysToExpiry: number | null;
  /** دخلت مدة التنبيه الأول في الإعدادات أو انتهت */
  expiringSoon: boolean;
  status: number;
  statusName: string;
  decisionDate: string | null;
  decisionReason: string | null;
  decidedByName: string | null;
  attachmentsCount: number;
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  canEdit: boolean;
  /** إضافة مرفقاته (صورة الكفالة أو كتاب الإفراج) ما دام المشروع مفتوحاً */
  canAttach: boolean;
  canDelete: boolean;
  /** الحالات التي يستطيع تقريرها الآن (2 إفراج، 3 مصادرة، 1 تراجع عن القرار) */
  allowedStatuses: number[];
  /** تأمين نهائي لعقد لم يُستلم نهائياً، أو تأمين عرض ما زال في العملية: الإفراج عنه يحتاج سبباً */
  releaseNeedsReason: boolean;
}

export interface SupervisionGuaranteeFilter {
  /** رقم الكفالة أو المصرف أو المقاول أو كود المشروع */
  search?: string | null;
  status?: number | null;
  kind?: number | null;
  branchId?: number | null;
  projectId?: number | null;
  contractId?: number | null;
  tenderId?: number | null;
  bidId?: number | null;
  /** المحجوزة التي تنتهي خلال هذا العدد من الأيام (والمنتهية) */
  expiringWithinDays?: number | null;
  currency?: number | null;
  /** للمحجوزة: انتهت الحاجة إليها (عقد مستلم نهائياً، أو عرض خرج من المنافسة) */
  releasable?: boolean | null;
  /** للمحجوزة: انتهت مدتها */
  expired?: boolean | null;
  page?: number | null;
  pageSize?: number | null;
}

export interface SupervisionGuaranteeInput {
  /** عند الإضافة فقط، أحدهما */
  contractId?: number | null;
  bidId?: number | null;
  /** 1 أولي (وحده لتأمين عرض)، 2 نهائي */
  kind: number;
  /** 1 كفالة مصرفية، 2 شيك مصدق، 3 نقدي، 4 إعفاء */
  form: number;
  number?: string | null;
  /** إلزامي للكفالة المصرفية والشيك */
  bankName?: string | null;
  amount: number;
  currency: number;
  issueDate: string;
  /** فارغ = سارية حتى تُعاد (بلا تنبيه) */
  expiryDate?: string | null;
  rowVersion?: string | null;
}

export interface SupervisionGuaranteeDecisionInput {
  /** 2 إفراج، 3 مصادرة، 1 تراجع عن القرار (تعود محجوزة) */
  status: number;
  /** تاريخ القرار — للإفراج والمصادرة */
  date?: string | null;
  /** إلزامي للمصادرة والتراجع */
  reason?: string | null;
  rowVersion?: string | null;
}
