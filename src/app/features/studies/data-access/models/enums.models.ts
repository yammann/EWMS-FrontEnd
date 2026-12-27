/** فرع الدراسات المركزية — التعدادات (من studies.models.ts؛ التعليق الشارح للنسخة هناك) */

export interface EnumOption<T extends number = number> {
  value: T;
  label: string;
}

export const StudyDocumentStatus = {
  Draft: 1,
  PendingApproval: 2,
  Approved: 3,
  Rejected: 4,
  Cancelled: 5,
} as const;
export type StudyDocumentStatus = (typeof StudyDocumentStatus)[keyof typeof StudyDocumentStatus];
export const DOCUMENT_STATUSES: readonly EnumOption<StudyDocumentStatus>[] = [
  { value: 1, label: 'مسودة' },
  { value: 2, label: 'بانتظار الاعتماد' },
  { value: 3, label: 'معتمد' },
  { value: 4, label: 'مرفوض' },
  { value: 5, label: 'ملغى' },
];

export const URGENCIES: readonly EnumOption[] = [
  { value: 1, label: 'مستعجل' },
  { value: 2, label: 'عادي' },
];
export const WORK_TYPES: readonly EnumOption[] = [
  { value: 1, label: 'إنشاء جديد' },
  { value: 2, label: 'صيانة وترميم' },
  { value: 3, label: 'إنشاء جديد / صيانة وترميم' },
];
/** درجة أهمية التكليف الداخلي — كل الدرجات «سرية» (قرار المستخدم 2026-12-19) */
export const PRIORITIES: readonly EnumOption[] = [
  { value: 1, label: 'عاجل جداً وسري' },
  { value: 2, label: 'عاجل وسري' },
  { value: 3, label: 'عادي وسري' },
];
/** اسم درجة الأهمية للعرض من PRIORITIES لا من priorityName في رد الخادم (اسمه احتياطاً لقيمة غير معروفة) */
export function priorityLabel(a: { priority: number; priorityName: string }): string {
  return PRIORITIES.find((p) => p.value === a.priority)?.label ?? a.priorityName;
}

/** توصية الرد: «غير متاح» (3) لا يُصدر بعدها أمر بدء */
export const StudyRecommendation = { Accept: 1, Modify: 2, NotAvailable: 3 } as const;
export const RECOMMENDATIONS: readonly EnumOption[] = [
  { value: 1, label: 'قبول' },
  { value: 2, label: 'تعديل' },
  { value: 3, label: 'غير متاح' },
];
export const BUILDING_TYPES: readonly EnumOption[] = [
  { value: 1, label: 'إعادة تأهيل' },
  { value: 2, label: 'إنشاء جديد' },
  { value: 3, label: 'إعادة تأهيل جزئي' },
];

export const StudyProjectStatus = { Running: 1, Suspended: 2, Completed: 3, Cancelled: 4 } as const;
export type StudyProjectStatus = (typeof StudyProjectStatus)[keyof typeof StudyProjectStatus];
/** حالات المشروع بأسمائها (فلتر المشاريع وخطوة «المشروع» في السلسلة) */
export const PROJECT_STATUSES: readonly EnumOption<StudyProjectStatus>[] = [
  { value: 1, label: 'جارٍ' },
  { value: 2, label: 'معلّق' },
  { value: 3, label: 'مكتمل' },
  { value: 4, label: 'ملغى' },
];
/** ما يختاره المستخدم في تعديل المشروع (الإكمال والإلغاء بإجراءاتهما) */
export const EDITABLE_PROJECT_STATUSES: readonly EnumOption<StudyProjectStatus>[] =
  PROJECT_STATUSES.filter(
    (s) => s.value === StudyProjectStatus.Running || s.value === StudyProjectStatus.Suspended,
  );

export const StudyStageStatus = { NotStarted: 1, InProgress: 2, Closed: 3 } as const;
export type StudyStageStatus = (typeof StudyStageStatus)[keyof typeof StudyStageStatus];

export const StudyTaskStatus = { NotStarted: 1, InProgress: 2, Done: 3 } as const;
export type StudyTaskStatus = (typeof StudyTaskStatus)[keyof typeof StudyTaskStatus];
export const TASK_STATUSES: readonly EnumOption<StudyTaskStatus>[] = [
  { value: 1, label: 'لم تبدأ' },
  { value: 2, label: 'قيد التنفيذ' },
  { value: 3, label: 'منجزة' },
];

/** جهة المهمة: قسم مشارك، مكتب من قسم مشارك، أو عضو في الفريق */
export const StudyTaskTarget = { Department: 1, Office: 2, User: 3 } as const;
export type StudyTaskTarget = (typeof StudyTaskTarget)[keyof typeof StudyTaskTarget];
export const TASK_TARGETS: readonly EnumOption<StudyTaskTarget>[] = [
  { value: 1, label: 'قسم' },
  { value: 2, label: 'مكتب' },
  { value: 3, label: 'موظف' },
];

export const DrawingKind = {
  Architectural: 1,
  Structural: 2,
  Mep: 3,
  Interior: 4,
  Technical: 5,
} as const;
export type DrawingKind = (typeof DrawingKind)[keyof typeof DrawingKind];
export const DRAWING_KINDS: readonly EnumOption<DrawingKind>[] = [
  { value: 1, label: 'معماري' },
  { value: 2, label: 'إنشائي' },
  { value: 3, label: 'كهرباء وميكانيك' },
  { value: 4, label: 'تصميم داخلي' },
  { value: 5, label: 'تقني' },
];

export const DrawingStatus = {
  InPreparation: 1,
  PendingReview: 2,
  Approved: 3,
  Rejected: 4,
} as const;
export type DrawingStatus = (typeof DrawingStatus)[keyof typeof DrawingStatus];

/** قرار موقّع: «معتمد مع ملاحظات» والرفض يحتاجان ملاحظة */
export const StudyDecision = {
  Pending: 1,
  Approved: 2,
  ApprovedWithNotes: 3,
  Rejected: 4,
} as const;
export type StudyDecision = (typeof StudyDecision)[keyof typeof StudyDecision];
export const DECISIONS: readonly (EnumOption<StudyDecision> & { needsNote: boolean })[] = [
  { value: 2, label: 'معتمد', needsNote: false },
  { value: 3, label: 'معتمد مع ملاحظات', needsNote: true },
  { value: 4, label: 'مرفوض', needsNote: true },
];

/**
 * المستند الذي تمثّله مرحلة المشروع (0 = مرحلة عمل يضيفها القسم؛ غيره = مرحلة مستند يُنشئها النظام مع المشروع
 * مغلقة بتواريخه، بترتيب السلسلة: الطلب ← التكليف ← الرد ← معاملة الديوان ← أمر البدء، ووزنها 0)
 */
export const StudyLinkedDocument = {
  None: 0,
  Request: 1,
  Assignment: 2,
  Response: 3,
  StartOrder: 4,
  Diwan: 5,
} as const;
export type StudyLinkedDocument = (typeof StudyLinkedDocument)[keyof typeof StudyLinkedDocument];

/**
 * خطوات المشروع الإلزامية بعد عمل الأقسام (المساران): 1 عمل الأقسام ← إحالة ← 2 عند ضبط الجودة (قسمه وحده يدير مراحله
 * ومهامها، ومراحل العمل مقفلة) ← اعتماد بتوقيع ← 3 اعتمده ضبط الجودة (ينتظر الجدول الزمني لتنفيذ المشروع) ← رفع PDF وXML وتأكيدهما
 * ← 4 بانتظار الطباعة والأرشفة (مكتب الطباعة يطبع المخططات) ← «تمّت الطباعة والأرشفة» ← 5 طُبعت وأُرشفت: تسليم المشروع
 * قيد التوقيع، وبآخر توقيع يكتمل المشروع ويبقى في 5 (مكتمل + 5 = سُلِّم). الإعادة من الجودة أو رفض التسليم يعيدان إلى 1.
 * الإصدار بعد الأول (V2…، أُعيد فتحه بعد التسليم): 1 ← 2 ثم يكتمل بتوقيع رئيس الفرع على اعتماد الجودة (5 مباشرة).
 */
export const StudyQualityPhase = {
  Execution: 1,
  QualityControl: 2,
  QualityApproved: 3,
  ScheduleUploaded: 4,
  Archived: 5,
} as const;
export type StudyQualityPhase = (typeof StudyQualityPhase)[keyof typeof StudyQualityPhase];
export const QUALITY_PHASES: readonly EnumOption<StudyQualityPhase>[] = [
  { value: 1, label: 'عمل الأقسام' },
  { value: 2, label: 'عند ضبط الجودة' },
  { value: 3, label: 'بانتظار الجدول الزمني لتنفيذ المشروع' },
  { value: 4, label: 'بانتظار الطباعة والأرشفة' },
  { value: 5, label: 'طُبعت المخططات وأُرشفت' },
];

/** ملفا الجدول الزمني لتنفيذ المشروع (كلاهما مطلوب): 1 PDF للعرض والطباعة، 2 XML من Primavera P6 أو MS Project يُعرض تفاعلياً */
export const StudyScheduleFileKind = { Pdf: 1, Xml: 2 } as const;
export type StudyScheduleFileKind =
  (typeof StudyScheduleFileKind)[keyof typeof StudyScheduleFileKind];

/** مسار الدراسة: 1 دورة كاملة (المركزية)، 2 تنسيق ومتابعة (الأفرع الجغرافية) */
export const StudyTrack = { Full: 1, Coordination: 2 } as const;
export type StudyTrack = (typeof StudyTrack)[keyof typeof StudyTrack];
export const STUDY_TRACKS: readonly EnumOption<StudyTrack>[] = [
  { value: 1, label: 'دورة كاملة (المركزية)' },
  { value: 2, label: 'تنسيق ومتابعة (فرع جغرافي)' },
];

/** صاحب التواقيع والمرفقات والسجل (StudyEntityType) */
export const StudyOwnerType = {
  Request: 1,
  Assignment: 2,
  Response: 3,
  StartOrder: 4,
  Project: 5,
  Drawing: 8,
  Version: 9,
  DesignApproval: 10,
  DiwanTransaction: 14,
  /** تواقيع اعتماد الجدول الزمني لتنفيذ المشروع (ownerId = رقم المشروع) — 2026-12-10 */
  ExecutionSchedule: 15,
  /** اعتماد خطوة ضبط الجودة: ضبط الجودة ثم رئيس الفرع (ownerId = رقم المشروع) — 2026-12-12 */
  QualityApproval: 16,
} as const;
export type StudyOwnerType = (typeof StudyOwnerType)[keyof typeof StudyOwnerType];
