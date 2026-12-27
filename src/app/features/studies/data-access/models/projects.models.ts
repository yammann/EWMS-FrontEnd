/** فرع الدراسات المركزية — المشاريع (من studies.models.ts؛ التعليق الشارح للنسخة هناك) */
import { StudyApproval, StudyChain } from './chain.models';
import {
  DrawingKind,
  DrawingStatus,
  StudyLinkedDocument,
  StudyProjectStatus,
  StudyQualityPhase,
  StudyScheduleFileKind,
  StudyStageStatus,
  StudyTaskStatus,
  StudyTaskTarget,
  StudyTrack,
} from './enums.models';
import { StudyAttachment } from './records.models';

export interface ProjectMember {
  userId: number;
  fullName: string;
  roleTitle: string | null;
  assignedByName: string;
  assignedAt: string;
}

/** موظف في قوائم الاختيار (موظف نشط من فرع الدراسة، بلا بيانات حساسة) — StudyLookups/Employees */
export interface StudyEmployee {
  id: number;
  fullName: string;
  departmentId: number | null;
  departmentName: string | null;
  officeId: number | null;
  officeName: string | null;
}
/** مكتب من مكاتب قسم مشارك (هدف «مكتب» في مهمة المرحلة) */
export interface StudyOfficeOption {
  id: number;
  name: string;
}

export interface ProjectDepartment {
  id: number;
  departmentId: number;
  departmentName: string;
  addedByName: string;
  addedAt: string;
  members: ProjectMember[];
  /** مكاتب القسم مرتبة بالاسم (فارغة لقسم بلا مكاتب) */
  offices: StudyOfficeOption[];
  /** المستخدم الحالي يعيّن أعضاء هذا القسم (رئيسه) */
  canManageMembers: boolean;
}

/**
 * مرحلة مشروع؛ النسبة يحسبها الخادم (مغلقة = 100). لا أنواع مراحل: name يكتبه من يضيف مرحلة العمل (فريد في المشروع).
 * مرحلة المستند (linkedDocument ≠ 0) يُنشئها النظام مغلقة، ولا تُعدَّل ولا تُحذف، ووزنها 0 فلا تدخل في نسبة المشروع.
 */
export interface ProjectStage {
  id: number;
  projectId: number;
  name: string;
  linkedDocument: StudyLinkedDocument;
  linkedDocumentName: string;
  /** مرحلة من خطوة ضبط الجودة: يديرها قسم ضبط الجودة وحده، وتبقى آخر المراحل */
  isQualityControl: boolean;
  /** مرحلة «تقرير ضبط الجودة» الإلزامية: تُنشأ عند الإحالة إلى الجودة، لا تُحذف ولا يتغير اسمها */
  isQualityReport?: boolean;
  /**
   * إصدار المشروع الذي تُحسب فيه المرحلة: نسبة الإنجاز وسقف الأوزان والإحالة إلى الجودة من مراحل الإصدار الحالي وحدها، ومرحلة
   * سابقة يُعاد فتحها تنتقل إليه (2026-12-26)
   */
  projectVersion?: number;
  sortOrder: number;
  weight: number;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  actualStartDate: string | null;
  actualEndDate: string | null;
  status: StudyStageStatus;
  statusName: string;
  progress: number;
  responsibleDepartmentId: number | null;
  responsibleDepartmentName: string | null;
  closedByName: string | null;
  closedAt: string | null;
  /** العدد الكلي ونسبة المرحلة كاملان وإن لم تظهر لي كل مهامها */
  tasksTotal: number;
  tasksDone: number;
  rowVersion: string;
  /** إضافة مهمة: للقسم المسؤول عن المرحلة (أو مدير النظام) والمشروع والمرحلة مفتوحان */
  canAddTask: boolean;
  /** تعديل تاريخ النهاية بسبب (StudyStages/EndDate): مرحلة عمل أو جودة غير مغلقة، لمن يدير مراحل الخطوة الحالية */
  canChangeEndDate?: boolean;
}

/** إصدار من إصدارات مشروع أُعيد فتحه بعد تسليمه (V2، V3…): من أعاد فتحه ولماذا، وتاريخا الإصدار السابق، ومتى اكتمل */
export interface StudyProjectRevision {
  version: number;
  versionLabel: string;
  reason: string;
  reopenedByName: string;
  reopenedAt: string;
  previousPlannedEndDate: string;
  previousActualEndDate: string | null;
  completedAt: string | null;
}

/** تعديل تاريخ نهاية مخطط بسببه: entityType من StudyOwnerType (5 المشروع، 6 مرحلة، 7 مهمة) */
export interface StudyEndDateChange {
  id: number;
  entityType: number;
  entityTypeName: string;
  entityId: number;
  title: string;
  oldEndDate: string | null;
  newEndDate: string;
  reason: string;
  changedByName: string;
  changedAt: string;
}

/** تعديل تاريخ النهاية لمشروع أو مرحلة أو مهمة: السبب إلزامي (≤ 500) */
export interface StudyEndDateInput {
  endDate: string;
  reason: string;
  rowVersion?: string | null;
}

/** إعادة فتح مشروع مسلَّم كإصدار جديد: السبب إلزامي (≤ 1000)، والنهاية المخططة اليوم أو بعده */
export interface StudyProjectReopenInput {
  reason: string;
  plannedEndDate: string;
}

export interface StudyProject {
  id: number;
  code: string;
  name: string;
  /** null لمشروع فرع جغرافي (بلا أمر بدء) */
  startOrderId: number | null;
  startOrderNumber: string | null;
  requestId?: number;
  requestNumber?: string;
  studyBranchName?: string;
  track?: number;
  /** managerUserId = null: مدير من خارج النظام، واسمه في externalManagerName (utils/external-manager) */
  branchId: number;
  branchName: string;
  managerUserId: number | null;
  managerName: string;
  externalManagerName?: string | null;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate: string | null;
  actualEndDate: string | null;
  status: StudyProjectStatus;
  statusName: string;
  progress: number;
  /**
   * خطوة المشروع (1 عمل الأقسام، 2 عند ضبط الجودة، 3 اعتمده ضبط الجودة وينتظر المخطط، 4 أُكّد المخطط: قيد تواقيع اعتماده ما دام
   * scheduleApprovedAt فارغاً وإلا بانتظار الطباعة والأرشفة، 5 طُبعت المخططات وأُرشفت: بانتظار تأكيد التسليم، أو سُلِّم إن كان مكتملاً)
   */
  qualityPhase: StudyQualityPhase;
  qualityPhaseName: string;
  qualityReferredAt: string | null;
  /** آخر إعادة من ضبط الجودة إلى الأقسام وسببها (لا يُمسح السبب: هو سجلّ، والإعادة القائمة = أُعيد بعد آخر إحالة) */
  qualityReturnedAt: string | null;
  qualityReturnReason: string | null;
  qualityApprovedAt: string | null;
  qualityApprovedByName: string | null;
  /**
   * توقيع رئيس الفرع على اعتماد ضبط الجودة (2026-12-12): بعد QualityApprove يبقى المشروع في الخطوة 2 ومعه qualityApprovedAt حتى
   * يوقّع رئيس الفرع (فينتقل إلى 3) أو يعيده إلى ضبط الجودة بسبب (فيُمسح qualityApprovedAt). approvedAt فارغ للمعتمدة قبل التغيير.
   */
  qualityBranchHeadApprovedAt?: string | null;
  qualityBranchHeadReturnedAt?: string | null;
  qualityBranchHeadReturnReason?: string | null;
  /** لرئيس الفرع الذي حان دوره (في التفاصيل فقط): QualityBranchHead/{id}/Approve و Return */
  canApproveQualityAsBranchHead?: boolean;
  canReturnQualityAsBranchHead?: boolean;
  /**
   * سطرا توقيع اعتماد الجودة (ضبط الجودة ثم رئيس الفرع، ownerType 16)، آخر جولة — في التفاصيل فقط، لصاحب الرؤية الكاملة وقسم
   * الجودة والموقّعين؛ فارغة قبل أول اعتماد
   */
  qualityApprovals?: StudyApproval[];
  /** من أكّد رفع الجدول الزمني لتنفيذ المشروع ومتى (الخطوة 4) */
  scheduleSubmittedAt: string | null;
  scheduleSubmittedByName: string | null;
  /** اكتمال تواقيع اعتماد المخطط (الاسم = آخر موقّع، رئيس الفرع) — 2026-12-10 */
  scheduleApprovedAt?: string | null;
  scheduleApprovedByName?: string | null;
  /** آخر رفض للمخطط من أحد موقّعيه وسببه (يعيد المشروع إلى الخطوة 3) */
  scheduleReturnedAt?: string | null;
  scheduleReturnReason?: string | null;
  /** آخر تأكيد لطباعة المخططات وأرشفتها (الخطوة 5)؛ المشاريع التي سبقت الخطوة بلا قيمة */
  archivedAt: string | null;
  archivedByName: string | null;
  /** تأكيد تسليم المشروع (الديوان أو التنسيق والارتباط، 2026-12-10)؛ المسلَّمة بالتواقيع قبله بلا قيمة */
  handedOverAt?: string | null;
  handedOverByName?: string | null;
  /** زر «تأكيد التسليم»: ConfirmStudyProjectHandover والمشروع جارٍ في الخطوة 5 (في القائمة والتفاصيل) */
  canConfirmHandover?: boolean;
  /**
   * الإصدار (2026-12-20): 1، ويزيد بإعادة فتح المشروع المسلَّم؛ versionLabel = «V2»… بجانب الكود. الإصدار بعد الأول يكتمل بتوقيع
   * رئيس الفرع على اعتماد الجودة (بلا جدول زمني ولا طباعة ولا تسليم)، وتبقى بيانات V1 منها في المشروع.
   */
  version?: number;
  versionLabel?: string;
  /** إعادة فتح المشروع المسلَّم كإصدار جديد: ReopenStudyProject والمشروع مكتمل */
  canReopen?: boolean;
  /** تعديل تاريخ نهاية المشروع بسبب (StudyProjects/EndDate): جارٍ أو معلّق، لمن يعدّله ويدير خطته */
  canChangeEndDate?: boolean;
  /** في التفاصيل فقط: إصدارات إعادة الفتح، الأحدث أولاً (فارغة لمشروع لم يُعَد فتحه) */
  versionHistory?: StudyProjectRevision[];
  /** في التفاصيل فقط ولصاحب الرؤية الكاملة: تعديلات تواريخ النهاية في المشروع ومراحله ومهامه، الأحدث أولاً */
  endDateHistory?: StudyEndDateChange[];
  createdByName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  canEdit: boolean;
  canDelete: boolean;
  canCancel: boolean;
  canReactivate: boolean;
  /** أرى المشروع كاملاً؛ وإلا فمراحلي ومهامي وفريقي بحسب viewLevel (1 كاملة، 2 مهام القسم، 3 مهام المكتب، 4 مهامي) */
  canViewFull: boolean;
  viewLevel: 1 | 2 | 3 | 4;
  viewLevelName: string;
  /** إحالة إلى ضبط الجودة: من يدير مراحل العمل، والخطوة 1، وكل مراحل العمل مغلقة (وواحدة على الأقل) */
  canReferToQuality: boolean;
  /** اعتماد خطوة الجودة بتوقيع: قسم ضبط الجودة، وفيها مرحلة جودة واحدة على الأقل وكلها مغلقة */
  canApproveQuality: boolean;
  /** إعادة المشروع من ضبط الجودة إلى الأقسام بسبب */
  canReturnFromQuality: boolean;
  /**
   * الجدول الزمني لتنفيذ المشروع (بعد اعتماد الجودة، في التفاصيل فقط): يراه صاحب الرؤية الكاملة ومن يملك رفعه؛ الرفع والاستبدال
   * للتخطيط وإدارة المشاريع (UploadStudyExecutionSchedule) في الخطوتين 3 و4 حتى تُؤكَّد الطباعة والأرشفة، والتأكيد في 3 ومعه
   * الملفان PDF وXML (كلاهما مطلوب منذ 2026-12-20).
   */
  canViewSchedule: boolean;
  canUploadSchedule: boolean;
  canSubmitSchedule: boolean;
  /** للموقّع الذي حان دوره في تواقيع المخطط (الخطوة 4، في التفاصيل فقط): الموافقة، أو الرفض بسبب */
  canApproveSchedule?: boolean;
  canReturnSchedule?: boolean;
  scheduleFiles: StudyScheduleFile[];
  /**
   * تواقيع اعتماد المخطط بترتيبها، آخر جولة فقط (التأكيد التالي يستبدلها): المركزية إدارة التصميم ثم إدارة المشاريع ثم رئيس
   * الفرع، والجغرافي ضبط الجودة ثم التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع. في التفاصيل فقط ولمن يرى المخطط.
   */
  scheduleApprovals?: StudyApproval[];
  /**
   * مراحل الخطوة الحالية: في عمل الأقسام مراحل العمل (الجغرافي للتنسيق وحده، والمركزية لغير التنسيق والجودة)، وعند ضبط
   * الجودة مراحل الجودة لقسمه وحده، وبعد اعتماده لا شيء. canEditStages يشمل الترتيب، وcanCloseStages إعادة الفتح.
   */
  canAddStage: boolean;
  canEditStages: boolean;
  canDeleteStages: boolean;
  canCloseStages: boolean;
  /** في التفاصيل فقط */
  chain: StudyChain | null;
  /**
   * approvals = سطور تسليم المشروع القديمة (2026-12-05 → 12-10) للقراءة فقط: التسليم اليوم تأكيد واحد (handedOverAt)،
   * فلا تُنشأ سطور جديدة. فارغة لمن لا يوقّع منها.
   */
  departments: ProjectDepartment[];
  stages: ProjectStage[];
  approvals: StudyApproval[];
  /** تقارير ضبط الجودة، جولة لكل تقرير والأحدث أولاً — في التفاصيل فقط، لصاحب الرؤية الكاملة ولقسم ضبط الجودة */
  qualityReports?: StudyQualityReport[];
}

/**
 * تقرير ضبط الجودة (PDF) لجولة إحالة (2026-12-10): يرفعه المكلَّف بمهمة «رفع تقرير ضبط الجودة» الإلزامية.
 * isCurrent = تقرير الجولة الحالية. الملف من StudyProjects/QualityReport/{id}.
 */
export interface StudyQualityReport {
  id: number;
  referredAt: string;
  isCurrent: boolean;
  fileName: string;
  contentType: string;
  size: number;
  uploadedByName: string;
  uploadedAt: string;
}

/** مخطط في صفحة الطباعة والأرشفة؛ للمعماري النسخة التي تُطبع (آخر معتمدة، وإلا آخر نسخة) وملفاتها مضافة إلى files */
export interface StudyArchiveDrawing {
  id: number;
  kind: DrawingKind;
  kindName: string;
  name: string;
  drawingNumber: string;
  drawingDate: string;
  departmentName: string;
  status: DrawingStatus;
  statusName: string;
  versionId: number | null;
  versionLabel: string | null;
  versionStatus: number | null;
  versionStatusName: string | null;
  /** ملفات المخطط (ownerType 8) وملفات نسخته (9)؛ canDelete دائماً false. previewable = يُطبع من المتصفح (PDF والصور) */
  files: StudyAttachment[];
}

/**
 * صفحة «الطباعة والأرشفة» (StudyProjects/Archive/{id}): لمن يرى المخططات ولمكتب الطباعة والأرشفة. canConfirm = المكتب
 * والمشروع جارٍ في الخطوة 4 بعد اكتمال تواقيع المخطط؛ التأكيد يقفل المخططات، ثم ينتظر المشروع تأكيد التسليم من الديوان أو
 * التنسيق والارتباط (2026-12-10: لا تواقيع تُرسل).
 */
export interface StudyProjectArchive {
  projectId: number;
  code: string;
  name: string;
  status: StudyProjectStatus;
  statusName: string;
  qualityPhase: StudyQualityPhase;
  qualityPhaseName: string;
  track: StudyTrack;
  trackName: string;
  studyBranchName: string;
  managerName: string;
  externalManagerName?: string | null;
  scheduleSubmittedAt: string | null;
  scheduleSubmittedByName: string | null;
  scheduleApprovedAt?: string | null;
  scheduleApprovedByName?: string | null;
  archivedAt: string | null;
  archivedByName: string | null;
  /** التقرير الذي اعتُمدت به الجودة؛ null للمشاريع التي سبقت التقرير الإلزامي */
  qualityReport?: StudyQualityReport | null;
  qualityApprovedAt?: string | null;
  qualityApprovedByName?: string | null;
  canConfirm: boolean;
  chain: StudyChain | null;
  drawings: StudyArchiveDrawing[];
}
/**
 * رابط تنزيل مخططات المشروع بملف ZIP (StudyDrawings/ZipLink): url نسبي قصير العمر (دقيقتان) يُفتح فوراً بالتنقل، لا عبر
 * HttpClient (قد يبلغ الملف غيغابايتات)؛ مرتبط بالمستخدم وجلسته فلا يُحفظ ولا يُعرض.
 */
export interface StudyDrawingsZipLink {
  url: string;
  expiresAt: string;
  fileName: string;
  fileCount: number;
  totalSize: number;
}

/** ملف من ملفي الجدول الزمني لتنفيذ المشروع (واحد لكل نوع؛ الاستبدال يحدّثه) */
export interface StudyScheduleFile {
  id: number;
  kind: StudyScheduleFileKind;
  kindName: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedByName: string;
  uploadedAt: string;
}

/** ارتباط مهمة بسابقتها: type 0 FF، 1 FS، 2 SF، 3 SS (أرقام MSPDI، وP6 يُحوَّل إليها)؛ lagDays بأيام العمل (سالب = تقديم) */
export interface StudySchedulePredecessor {
  uid: number;
  type: 0 | 1 | 2 | 3;
  typeName: string;
  lagDays: number;
}

/**
 * مهمة من ملف XML كما يقرؤها الخادم؛ التواريخ محلية بلا منطقة زمنية. في Primavera P6: عقدة WBS مهمة ملخّصة uid سالب
 * ورمزها برمز المشروع (M500.1.1)، والنشاط wbs = رمزه (A1000)، والحرج من الفائض، ولا خط أساس.
 */
export interface StudyScheduleTask {
  uid: number;
  id: number;
  name: string;
  wbs: string | null;
  outlineLevel: number;
  start: string | null;
  finish: string | null;
  actualStart: string | null;
  actualFinish: string | null;
  baselineStart: string | null;
  baselineFinish: string | null;
  durationDays: number;
  percentComplete: number;
  isSummary: boolean;
  isMilestone: boolean;
  isCritical: boolean;
  resources: string | null;
  notes: string | null;
  predecessors: StudySchedulePredecessor[];
}

/**
 * المخطط مقروءاً من ملف XML للعرض التفاعلي؛ format = «Primavera P6» أو «MS Project»؛ statusDate = تاريخ الحالة (DataDate في P6)؛
 * truncated = قُطع عند 10000 مهمة (taskCount العدد الكلي)
 */
export interface StudyScheduleTimeline {
  format: string;
  title: string | null;
  startDate: string | null;
  finishDate: string | null;
  statusDate: string | null;
  taskCount: number;
  truncated: boolean;
  tasks: StudyScheduleTask[];
}

export interface StudyProjectInput {
  /** لمشاريع المركزية فقط */
  startOrderId?: number;
  /** يُطلب فقط إن لم يكن للتكليف كود */
  code?: string | null;
  name: string;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate?: string | null;
  managerUserId?: number | null;
  status?: StudyProjectStatus | null;
  /** عند التعديل فقط، بديل managerUserId: اسم مدير من خارج النظام (الاثنان فارغان = بلا تغيير)؛ الإنشاء ينسخ مدير أمر البدء */
  externalManagerName?: string | null;
  rowVersion?: string | null;
}

/** مرحلة عمل: projectId عند الإنشاء فقط؛ responsibleDepartmentId في مشروع الفرع الجغرافي التنسيق والارتباط (يملؤه الخادم إن تُرك) */
export interface StudyStageInput {
  projectId: number;
  name: string;
  weight: number;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  actualStartDate?: string | null;
  responsibleDepartmentId?: number | null;
  status?: StudyStageStatus | null;
  rowVersion?: string | null;
}

/** مهمة مرحلة؛ canUpdateProgress = هو المكلَّف (أو مكتبه أو قسمه) */
export interface StageTask {
  id: number;
  stageId: number;
  stageName: string;
  projectId: number;
  projectCode: string;
  projectName: string;
  targetType: StudyTaskTarget;
  targetTypeName: string;
  targetName: string;
  departmentId: number | null;
  officeId: number | null;
  assigneeUserId: number | null;
  assignedByName: string;
  title: string;
  description: string | null;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  actualStartDate: string | null;
  actualEndDate: string | null;
  progress: number;
  weight: number;
  status: StudyTaskStatus;
  statusName: string;
  createdAt: string;
  updatedAt: string | null;
  rowVersion: string;
  canEdit: boolean;
  canUpdateProgress: boolean;
  /** تعديل تاريخ النهاية بسبب (StudyTasks/EndDate): canEdit والمهمة غير منجزة */
  canChangeEndDate?: boolean;
  /** canEdit وليست مهمة رفع تقرير ضبط الجودة الإلزامية (2026-12-10): زر الحذف يتبعه لا canEdit */
  canDelete: boolean;
  /** مهمة «رفع تقرير ضبط الجودة» الإلزامية: تكتمل برفع التقرير PDF فقط، ولا يتغير عنوانها */
  isQualityReport?: boolean;
  /** تقرير الجولة الحالية لمهمة التقرير؛ null = لم يُرفع بعد */
  qualityReport?: StudyQualityReport | null;
  /** رفع التقرير أو استبداله: المكلَّف، والمشروع عند ضبط الجودة، والمرحلة مفتوحة */
  canUploadReport?: boolean;
}
/** جهة واحدة فقط حسب targetType (قسم أو مكتب أو موظف) */
export interface StageTaskInput {
  stageId: number;
  targetType: StudyTaskTarget;
  departmentId?: number | null;
  officeId?: number | null;
  assigneeUserId?: number | null;
  title: string;
  description?: string | null;
  plannedStartDate?: string | null;
  plannedEndDate?: string | null;
  weight: number;
  rowVersion?: string | null;
}
export interface StageTaskProgressInput {
  progress: number;
  status: StudyTaskStatus;
}
