import { StudyArchiveDrawing, StudyQualityReport, StudyScheduleFile } from '@features/studies';

/** فرع الإشراف الهندسي — المشاريع، الدراسات الجاهزة، ملف الدراسة، وجدول الكميات (نسخة من DTOs الباكاند EngineeringSupervision) */

/** متابعة المشروع مجموعةً من عقوده الموقّعة غير المفسوخة. ما يخص الزيارات والملاحظات null لمن لا يرى الزيارات، وتفاصيل كل عقد في followUp الخاص به. */
export interface SupervisionProjectFollowUp {
  /** متوسط إنجاز العقود مرجَّحاً بقيمها، وعقد بلا نسبة بعدُ = 0. null = لا نسبة لأي منها، أو عملاتها مختلفة وينقص سعر صرف أحدها */
  progressPercent: number | null;
  /** كل ما دخل في المتوسط مقيس من محاضر الحصر */
  progressIsMeasured: boolean;
  /** عقود قيد التنفيذ تجاوزت مدتها، وأكبر تأخير فيها بالأيام */
  delayedContracts: number;
  delayDays: number;
  lastVisitAt: string | null;
  /** أقرب موعد زيارة في عقوده (وقد يكون فات) */
  nextVisitAt: string | null;
  visitsAwaitingResults: number | null;
  openFindings: number | null;
  overdueFindings: number | null;
  urgentFindings: number | null;
}

export interface SupervisionProject {
  id: number;
  branchId: number;
  branchName: string;
  code: string;
  name: string;
  /** null = مشروع قائم بلا دراسة. مع دراسة تكون هويته منسوخة منها ومقفلة (الكود والاسم والجهتان والمحافظة والمنطقة وطبيعته) */
  studyProjectId: number | null;
  /** إصدار الدراسة عند الفتح، وإصدارها الآن؛ hasNewerStudyVersion = أُعيد فتح الدراسة بعده */
  studyVersion: number | null;
  studyCurrentVersion: number | null;
  hasNewerStudyVersion: boolean;
  executingBranchId: number;
  executingBranchName: string;
  siteId: number | null;
  siteName: string | null;
  followerUserId: number | null;
  followerName: string | null;
  ownerBeneficiaryId: number | null;
  ownerName: string;
  subBeneficiaryId: number | null;
  subOwnerName: string | null;
  governorateCode: string;
  governorateName: string;
  area: string | null;
  workType: number;
  workTypeName: string;
  executionOrderNumber: string;
  executionOrderDate: string;
  ownerContractNumber: string | null;
  ownerContractDate: string | null;
  status: number;
  statusName: string;
  /** سبب آخر تغيير للحالة ووقته (من سجل النشاط) — في التفاصيل فقط */
  statusReason: string | null;
  statusChangedAt: string | null;
  /** آخر حدث في سجل المشروع؛ isStale = جارٍ ومضت مدة الإعدادات بلا تحديث */
  lastActivityAt: string;
  isStale: boolean;
  contractsCount: number;
  /** عقود لم ينتهِ أمرها (تمنع إكمال المشروع وإلغاءه) */
  openContractsCount: number;
  tendersCount: number;
  /** عمليات تعاقد لم ينتهِ أمرها (تمنع إكمال المشروع وإلغاءه) */
  openTendersCount: number;
  /** كفالات محجوزة لم يُقرَّر أمرها، ومنها تأمينات عروض التعاقد (تمنع الإكمال) */
  heldGuaranteesCount: number;
  /** عقود مستلمة نهائياً أو مفسوخة: لا يُكمَل المشروع بلا واحد منها */
  executedContractsCount: number;
  /** رقم نسخة جدول الكميات المعمول بها؛ null = لا جدول */
  currentBoqId: number | null;
  currentBoqVersion: number | null;
  /** مرفقات المشروع نفسه (لا مرفقات عقوده وكفالاته) */
  attachmentsCount: number;
  /** وثائق المشروع وعقوده بكل أنواعها، ومنها ما لم يُؤرشف بعد */
  documentsCount: number;
  draftDocumentsCount: number;
  followUp: SupervisionProjectFollowUp;
  notes: string | null;
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  canEdit: boolean;
  canDelete: boolean;
  /** الحالات التي يستطيع نقل المشروع إليها الآن (1 جارٍ، 2 معلّق، 3 مكتمل، 4 ملغى) */
  allowedStatuses: number[];
  canViewStudyFiles: boolean;
  canImportBoq: boolean;
  canAddContract: boolean;
  canAddTender: boolean;
  /** وثيقة للمشروع كله أو لأحد عقوده */
  canAddDocument: boolean;
}

/** مشروع في قائمة اختيار أو فلتر (Options): أول 50 بالكود، والبحث في الخادم */
export interface SupervisionProjectOption {
  id: number;
  code: string;
  name: string;
  branchId: number;
  status: number;
  statusName: string;
}

export interface SupervisionProjectFilter {
  /** الكود أو الاسم أو الجهة المالكة أو رقم أمر التنفيذ */
  search?: string | null;
  status?: number | null;
  /** لنظرة المؤسسة */
  branchId?: number | null;
  executingBranchId?: number | null;
  /** مشاريع موقع واحد (صفحة الموقع والخريطة) */
  siteId?: number | null;
  followerUserId?: number | null;
  /** مشاريعي: أنا متابعها */
  mine?: boolean | null;
  governorateCode?: string | null;
  workType?: number | null;
  /** من تاريخ أمر التنفيذ وإليه */
  from?: string | null;
  to?: string | null;
  page?: number | null;
  pageSize?: number | null;
}

/** مشروع الإشراف. مع studyProjectId (عند الفتح) تُنسخ الهوية من الدراسة ويُتجاهل ما أُرسل منها: الكود والاسم والجهتان والمحافظة والمنطقة وطبيعة المشروع، والموقع إن كان للدراسة موقع. وتبقى مقفلة في التعديل. */
export interface SupervisionProjectInput {
  /** عند الفتح ولنظرة المؤسسة فقط؛ غيرها يفتحه في فرعه */
  branchId?: number | null;
  /** الدراسة المسلَّمة (من ReadyStudies) — عند الفتح فقط؛ فارغ = مشروع قائم بلا دراسة */
  studyProjectId?: number | null;
  executingBranchId: number;
  siteId?: number | null;
  followerUserId?: number | null;
  code?: string | null;
  name?: string | null;
  /** الجهة المالكة من القائمة، أو اسمها في ownerName إن لم تكن فيها */
  ownerBeneficiaryId?: number | null;
  ownerName?: string | null;
  /** الجهة الفرعية من قائمة الجهة المالكة، أو اسمها في subOwnerName */
  subBeneficiaryId?: number | null;
  subOwnerName?: string | null;
  governorateCode?: string | null;
  area?: string | null;
  /** 1 إنشاء، 2 صيانة وترميم، 3 إنشاء وصيانة وترميم */
  workType: number;
  executionOrderNumber: string;
  executionOrderDate: string;
  ownerContractNumber?: string | null;
  ownerContractDate?: string | null;
  notes?: string | null;
  rowVersion?: string | null;
}

export interface SupervisionProjectStatusInput {
  /** 1 جارٍ، 2 معلّق، 3 مكتمل، 4 ملغى */
  status: number;
  /** إلزامي للتعليق والإلغاء وإعادة فتح مشروع مكتمل أو ملغى */
  reason?: string | null;
  rowVersion?: string | null;
}

/** دراسة مسلَّمة لم يُفتح لها مشروع إشراف: ما يكفي لفتحه، بلا كلف ولا مراسلات */
export interface SupervisionReadyStudy {
  studyProjectId: number;
  code: string;
  name: string;
  /** 1 = V1… */
  version: number;
  studyBranchName: string;
  ownerBeneficiaryId: number | null;
  ownerName: string;
  subBeneficiaryId: number | null;
  subOwnerName: string | null;
  governorateCode: string;
  governorateName: string;
  area: string | null;
  cityOrVillage: string | null;
  /** فارغ = دراسة بلا موقع: يُختار موقعها عند فتح مشروع الإشراف */
  siteId: number | null;
  siteName: string | null;
  workType: number;
  workTypeName: string;
  /** منسق الدراسة (للاستفسار) */
  coordinatorName: string | null;
  deliveredAt: string | null;
}

export interface SupervisionReadyStudyFilter {
  /** كود الدراسة أو اسمها أو جهتها */
  search?: string | null;
  governorateCode?: string | null;
  page?: number | null;
  pageSize?: number | null;
}

/** ملف الدراسة كما يراه الإشراف (قراءة فقط): المخططات بنسختها المطبوعة وملفاتها، ملفات الجدول الزمني لتنفيذ المشروع، وتقرير ضبط الجودة. بلا كلف الدراسة ولا مراسلاتها. تُنزَّل الملفات من مسارات SupervisionProjects/Study لا من مسارات الدراسات. */
export interface SupervisionStudyPackage {
  studyProjectId: number;
  code: string;
  name: string;
  /** إصدار الدراسة الآن، والإصدار الذي فُتح عليه مشروع الإشراف */
  version: number;
  openedVersion: number | null;
  /** حالة الدراسة: 3 مكتملة، 1 جارية = أُعيد فتحها كإصدار أحدث ولم يكتمل بعد */
  status: number;
  statusName: string;
  studyBranchName: string;
  coordinatorName: string | null;
  deliveredAt: string | null;
  deliveredByName: string | null;
  drawings: StudyArchiveDrawing[];
  scheduleFiles: StudyScheduleFile[];
  /** للجدول ملف XML: يُعرض تفاعلياً من Timeline */
  hasTimeline: boolean;
  qualityReport: StudyQualityReport | null;
}

export interface SupervisionBoqItem {
  id: number;
  sortOrder: number;
  code: string;
  section: string | null;
  description: string;
  unit: string;
  quantity: number;
  estimatedUnitPrice: number | null;
  estimatedTotal: number | null;
  /** ما تعاقدت عليه عقود المشروع غير الملغاة ولا المفسوخة من هذا البند */
  contractedQuantity: number;
}

/** نسخة من جدول الكميات. estimatedTotal والأسعار null لمن لا يملك صلاحية رؤية الأسعار التقديرية (pricesHidden) */
export interface SupervisionBoq {
  id: number;
  projectId: number;
  versionNumber: number;
  isCurrent: boolean;
  currency: number;
  currencyName: string;
  /** ملف Excel المستورد؛ null = إدخال يدوي */
  sourceFileName: string | null;
  itemsCount: number;
  estimatedTotal: number | null;
  pricesHidden: boolean;
  importedByName: string;
  importedAt: string;
  /** بنود عقود مربوطة بها: لا تُحذف */
  inUse: boolean;
  canDelete: boolean;
  /** في Get فقط */
  items: SupervisionBoqItem[];
}

export interface SupervisionBoqItemInput {
  code?: string | null;
  /** الباب أو الاختصاص */
  section?: string | null;
  description?: string | null;
  unit?: string | null;
  quantity: number;
  estimatedUnitPrice?: number | null;
}

/** نسخة جديدة من جدول الكميات بالإدخال (الاستيراد من Excel في Import) */
export interface SupervisionBoqInput {
  /** عملة الأسعار التقديرية: 1 دولار، 2 ليرة سورية */
  currency: number;
  items: SupervisionBoqItemInput[];
}
