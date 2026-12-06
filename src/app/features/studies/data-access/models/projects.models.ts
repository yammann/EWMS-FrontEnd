/** فرع الدراسات المركزية — المشاريع (من studies.models.ts؛ التعليق الشارح للنسخة هناك) */
import { StudyApproval, StudyChain } from './chain.models';
import {
  DrawingKind, DrawingStatus, StudyLinkedDocument, StudyProjectStatus, StudyQualityPhase, StudyScheduleFileKind, StudyStageStatus,
  StudyTaskStatus, StudyTaskTarget, StudyTrack
} from './enums.models';
import { StudyAttachment } from './records.models';

export interface ProjectMember { userId: number; fullName: string; roleTitle: string | null; assignedByName: string; assignedAt: string; }

/** موظف في قوائم الاختيار (موظف نشط من فرع الدراسة، بلا بيانات حساسة) — StudyLookups/Employees */
export interface StudyEmployee {
  id: number; fullName: string; departmentId: number | null; departmentName: string | null;
  officeId: number | null; officeName: string | null;
}
/** مكتب من مكاتب قسم مشارك (هدف «مكتب» في مهمة المرحلة) */
export interface StudyOfficeOption { id: number; name: string; }

export interface ProjectDepartment {
  id: number; departmentId: number; departmentName: string; addedByName: string; addedAt: string;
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
  id: number; projectId: number; name: string; linkedDocument: StudyLinkedDocument; linkedDocumentName: string;
  /** مرحلة من خطوة ضبط الجودة: يديرها قسم ضبط الجودة وحده، وتبقى آخر المراحل */
  isQualityControl: boolean;
  sortOrder: number; weight: number;
  plannedStartDate: string | null; plannedEndDate: string | null; actualStartDate: string | null; actualEndDate: string | null;
  status: StudyStageStatus; statusName: string; progress: number;
  responsibleDepartmentId: number | null; responsibleDepartmentName: string | null;
  closedByName: string | null; closedAt: string | null;
  /** العدد الكلي ونسبة المرحلة كاملان وإن لم تظهر لي كل مهامها */
  tasksTotal: number; tasksDone: number; rowVersion: string;
  /** إضافة مهمة: للقسم المسؤول عن المرحلة (أو مدير النظام) والمشروع والمرحلة مفتوحان */
  canAddTask: boolean;
}

export interface StudyProject {
  id: number; code: string; name: string;
  /** null لمشروع فرع جغرافي (بلا أمر بدء) */
  startOrderId: number | null; startOrderNumber: string | null;
  requestId?: number; requestNumber?: string; studyBranchName?: string; track?: number;
  branchId: number; branchName: string; managerUserId: number; managerName: string;
  plannedStartDate: string; plannedEndDate: string; actualStartDate: string | null; actualEndDate: string | null;
  status: StudyProjectStatus; statusName: string; progress: number;
  /**
   * خطوة المشروع (1 عمل الأقسام، 2 عند ضبط الجودة، 3 اعتمده ضبط الجودة وينتظر المخطط، 4 أُكّد المخطط وينتظر الطباعة والأرشفة،
   * 5 طُبعت المخططات وأُرشفت: تسليم المشروع قيد التوقيع، أو سُلِّم إن كان المشروع مكتملاً)
   */
  qualityPhase: StudyQualityPhase; qualityPhaseName: string; qualityReferredAt: string | null;
  /** آخر إعادة من ضبط الجودة إلى الأقسام وسببها (لا يُمسح السبب: هو سجلّ، والإعادة القائمة = أُعيد بعد آخر إحالة) */
  qualityReturnedAt: string | null; qualityReturnReason: string | null;
  qualityApprovedAt: string | null; qualityApprovedByName: string | null;
  /** من أكّد رفع مخطط التنفيذ الزمني ومتى (الخطوة 4) */
  scheduleSubmittedAt: string | null; scheduleSubmittedByName: string | null;
  /** آخر تأكيد لطباعة المخططات وأرشفتها (الخطوة 5)؛ المشاريع التي سبقت الخطوة بلا قيمة */
  archivedAt: string | null; archivedByName: string | null;
  createdByName: string; createdAt: string; updatedAt: string | null; rowVersion: string;
  canEdit: boolean; canDelete: boolean; canCancel: boolean; canReactivate: boolean;
  /** أرى المشروع كاملاً؛ وإلا فمراحلي ومهامي وفريقي بحسب viewLevel (1 كاملة، 2 مهام القسم، 3 مهام المكتب، 4 مهامي) */
  canViewFull: boolean; viewLevel: 1 | 2 | 3 | 4; viewLevelName: string;
  /** إحالة إلى ضبط الجودة: من يدير مراحل العمل، والخطوة 1، وكل مراحل العمل مغلقة (وواحدة على الأقل) */
  canReferToQuality: boolean;
  /** اعتماد خطوة الجودة بتوقيع: قسم ضبط الجودة، وفيها مرحلة جودة واحدة على الأقل وكلها مغلقة */
  canApproveQuality: boolean;
  /** إعادة المشروع من ضبط الجودة إلى الأقسام بسبب */
  canReturnFromQuality: boolean;
  /**
   * مخطط التنفيذ الزمني (بعد اعتماد الجودة، في التفاصيل فقط): يراه صاحب الرؤية الكاملة ومن يملك رفعه؛ الرفع والاستبدال
   * للتخطيط وإدارة المشاريع (UploadStudyExecutionSchedule) في الخطوتين 3 و4 حتى تُؤكَّد الطباعة والأرشفة، والتأكيد في 3 ومعه
   * ملف PDF (XML اختياري للعرض التفاعلي).
   */
  canViewSchedule: boolean; canUploadSchedule: boolean; canSubmitSchedule: boolean;
  scheduleFiles: StudyScheduleFile[];
  /**
   * مراحل الخطوة الحالية: في عمل الأقسام مراحل العمل (الجغرافي للتنسيق وحده، والمركزية لغير التنسيق والجودة)، وعند ضبط
   * الجودة مراحل الجودة لقسمه وحده، وبعد اعتماده لا شيء. canEditStages يشمل الترتيب، وcanCloseStages إعادة الفتح.
   */
  canAddStage: boolean; canEditStages: boolean; canDeleteStages: boolean; canCloseStages: boolean;
  /** في التفاصيل فقط */
  chain: StudyChain | null;
  /**
   * approvals = سطور تسليم المشروع (2026-12-05، حلّت محلّ طلب اعتماد الإنجاز): تُنشأ عند تأكيد الطباعة والأرشفة — المركزية
   * إدارة المشاريع ثم رئيس الفرع، والجغرافي التنسيق والارتباط ثم إدارة المشاريع ثم رئيس الفرع. فارغة لمن لا يوقّع منها.
   */
  departments: ProjectDepartment[]; stages: ProjectStage[]; approvals: StudyApproval[];
}

/** مخطط في صفحة الطباعة والأرشفة؛ للمعماري النسخة التي تُطبع (آخر معتمدة، وإلا آخر نسخة) وملفاتها مضافة إلى files */
export interface StudyArchiveDrawing {
  id: number; kind: DrawingKind; kindName: string; name: string; drawingNumber: string; drawingDate: string;
  departmentName: string; status: DrawingStatus; statusName: string;
  versionId: number | null; versionLabel: string | null; versionStatus: number | null; versionStatusName: string | null;
  /** ملفات المخطط (ownerType 8) وملفات نسخته (9)؛ canDelete دائماً false. previewable = يُطبع من المتصفح (PDF والصور) */
  files: StudyAttachment[];
}

/**
 * صفحة «الطباعة والأرشفة» (StudyProjects/Archive/{id}): لمن يرى المخططات ولمكتب الطباعة والأرشفة. canConfirm = المكتب
 * والمشروع جارٍ في الخطوة 4؛ التأكيد يقفل المخططات ويرسل تسليم المشروع للتوقيع تلقائياً.
 */
export interface StudyProjectArchive {
  projectId: number; code: string; name: string;
  status: StudyProjectStatus; statusName: string;
  qualityPhase: StudyQualityPhase; qualityPhaseName: string;
  track: StudyTrack; trackName: string; studyBranchName: string; managerName: string;
  scheduleSubmittedAt: string | null; scheduleSubmittedByName: string | null;
  archivedAt: string | null; archivedByName: string | null;
  canConfirm: boolean;
  chain: StudyChain | null;
  drawings: StudyArchiveDrawing[];
}
/** ملف من ملفي مخطط التنفيذ الزمني (واحد لكل نوع؛ الاستبدال يحدّثه) */
export interface StudyScheduleFile {
  id: number; kind: StudyScheduleFileKind; kindName: string; fileName: string; contentType: string; size: number;
  uploadedByName: string; uploadedAt: string;
}

/** ارتباط مهمة بسابقتها: type 0 FF، 1 FS، 2 SF، 3 SS (أرقام MSPDI، وP6 يُحوَّل إليها)؛ lagDays بأيام العمل (سالب = تقديم) */
export interface StudySchedulePredecessor { uid: number; type: 0 | 1 | 2 | 3; typeName: string; lagDays: number; }

/**
 * مهمة من ملف XML كما يقرؤها الخادم؛ التواريخ محلية بلا منطقة زمنية. في Primavera P6: عقدة WBS مهمة ملخّصة uid سالب
 * ورمزها برمز المشروع (M500.1.1)، والنشاط wbs = رمزه (A1000)، والحرج من الفائض، ولا خط أساس.
 */
export interface StudyScheduleTask {
  uid: number; id: number; name: string; wbs: string | null; outlineLevel: number;
  start: string | null; finish: string | null; actualStart: string | null; actualFinish: string | null;
  baselineStart: string | null; baselineFinish: string | null;
  durationDays: number; percentComplete: number;
  isSummary: boolean; isMilestone: boolean; isCritical: boolean;
  resources: string | null; notes: string | null; predecessors: StudySchedulePredecessor[];
}

/**
 * المخطط مقروءاً من ملف XML للعرض التفاعلي؛ format = «Primavera P6» أو «MS Project»؛ statusDate = تاريخ الحالة (DataDate في P6)؛
 * truncated = قُطع عند 10000 مهمة (taskCount العدد الكلي)
 */
export interface StudyScheduleTimeline {
  format: string; title: string | null; startDate: string | null; finishDate: string | null; statusDate: string | null;
  taskCount: number; truncated: boolean; tasks: StudyScheduleTask[];
}

export interface StudyProjectInput {
  /** لمشاريع المركزية فقط */
  startOrderId?: number;
  /** يُطلب فقط إن لم يكن للتكليف كود */
  code?: string | null;
  name: string; plannedStartDate: string; plannedEndDate: string; actualStartDate?: string | null;
  managerUserId?: number | null; status?: StudyProjectStatus | null;
  rowVersion?: string | null;
}

/** مرحلة عمل: projectId عند الإنشاء فقط؛ responsibleDepartmentId في مشروع الفرع الجغرافي التنسيق والارتباط (يملؤه الخادم إن تُرك) */
export interface StudyStageInput {
  projectId: number; name: string; weight: number;
  plannedStartDate?: string | null; plannedEndDate?: string | null; actualStartDate?: string | null;
  responsibleDepartmentId?: number | null; status?: StudyStageStatus | null;
  rowVersion?: string | null;
}

/** مهمة مرحلة؛ canUpdateProgress = هو المكلَّف (أو مكتبه أو قسمه) */
export interface StageTask {
  id: number; stageId: number; stageName: string; projectId: number; projectCode: string; projectName: string;
  targetType: StudyTaskTarget; targetTypeName: string; targetName: string;
  departmentId: number | null; officeId: number | null; assigneeUserId: number | null;
  assignedByName: string; title: string; description: string | null;
  plannedStartDate: string | null; plannedEndDate: string | null; actualStartDate: string | null; actualEndDate: string | null;
  progress: number; weight: number; status: StudyTaskStatus; statusName: string;
  createdAt: string; updatedAt: string | null; rowVersion: string;
  canEdit: boolean; canUpdateProgress: boolean;
}
/** جهة واحدة فقط حسب targetType (قسم أو مكتب أو موظف) */
export interface StageTaskInput {
  stageId: number; targetType: StudyTaskTarget;
  departmentId?: number | null; officeId?: number | null; assigneeUserId?: number | null;
  title: string; description?: string | null; plannedStartDate?: string | null; plannedEndDate?: string | null;
  weight: number; rowVersion?: string | null;
}
export interface StageTaskProgressInput { progress: number; status: StudyTaskStatus; }
