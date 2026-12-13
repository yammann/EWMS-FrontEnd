/**
 * لوحة مؤشرات الدراسات — GET api/Dashboard/Studies (صلاحية ViewStudyDashboard، حدّها دراسات فرع المستخدم).
 * الدراسة = طلب تجهيز دراسة ليس مسودة، وتُعدّ في مرحلة واحدة فقط (أبعد خطوة بلغتها)، فمجموع counts = total.
 * المسميات والألوان مطابقة للوحة الدراسات المعتمدة (Power BI).
 */

/** عدد الدراسات في كل مرحلة (مراحل متنافية) */
export interface StudyStageCounts {
  awaitingAssignment: number;
  assigned: number;
  startOrdered: number;
  responded: number;
  cancelled: number;
  delivered: number;
}

export type StudyStageKey = keyof StudyStageCounts;

/** فرع دراسة (المركزية أو فرع جغرافي) */
export interface StudyDashboardBranch {
  studyBranchId: number;
  name: string;
  /** رمز الفرع: 0 المركزية، 1 الشمالية، 2 الجنوبية، 3 الوسطى، 4 الغربية، 5 الشرقية (يحدد لونه --geo-N) */
  code: number;
  total: number;
  counts: StudyStageCounts;
  /** مجموع جدول التكلفة بالليرة للردود المعتمدة (الدولار مضروب بسعر صرف الرد) */
  estimatedCostSyp: number;
  /** ردود بالدولار بلا سعر صرف: لم تدخل في المجموع */
  unconvertedCostCount: number;
}

export interface StudyDashboard {
  branchName: string;
  total: number;
  counts: StudyStageCounts;
  byStudyBranch: StudyDashboardBranch[];
  generatedAt: string;
}

export interface StudyStageMeta {
  key: StudyStageKey;
  /** الاسم في مفتاح «حالة التكاليف» وتلميح الأعمدة */
  label: string;
  /** عنوان المؤشر النصف دائري */
  gaugeLabel: string;
  /** لون المرحلة في الأعمدة والمفتاح */
  color: string;
  /** لون قوس المؤشر */
  gaugeColor: string;
  /** لون الرقم داخل قطعة العمود */
  ink: 'light' | 'dark';
}

/** المراحل بترتيب التكديس (من أسفل العمود إلى أعلاه) وترتيب المفتاح من اليسار */
export const STUDY_STAGES: readonly StudyStageMeta[] = [
  {
    key: 'awaitingAssignment',
    label: 'بانتظار إصدار التكليف',
    gaugeLabel: 'الدراسات بانتظار إصدار تكليف',
    color: 'var(--study-awaiting)',
    gaugeColor: 'var(--study-gauge-awaiting)',
    ink: 'light',
  },
  {
    key: 'assigned',
    label: 'تم إصدار التكليف',
    gaugeLabel: 'عدد الدراسات التي صدر بها تكليف',
    color: 'var(--study-assigned)',
    gaugeColor: 'var(--study-assigned)',
    ink: 'light',
  },
  {
    key: 'startOrdered',
    label: 'تم إصدار أمر الدراسة',
    gaugeLabel: 'الدراسات التي صدر بها أمر بدء',
    color: 'var(--study-ordered)',
    gaugeColor: 'var(--study-ordered)',
    ink: 'light',
  },
  {
    key: 'responded',
    label: 'تم الرد على التكليف',
    gaugeLabel: 'الدراسات التي تم الرد على تكليفها',
    color: 'var(--study-responded)',
    gaugeColor: 'var(--study-assigned)',
    ink: 'dark',
  },
  {
    key: 'cancelled',
    label: 'تم إلغاء المشروع',
    gaugeLabel: 'الدراسات التي صدر بها أمر إلغاء',
    color: 'var(--study-cancelled)',
    gaugeColor: 'var(--study-cancelled)',
    ink: 'light',
  },
  {
    key: 'delivered',
    label: 'تم تسليم الدراسة',
    gaugeLabel: 'عدد المشاريع التي تم تسليمها',
    color: 'var(--study-delivered)',
    gaugeColor: 'var(--study-delivered)',
    ink: 'light',
  },
];

/** ترتيب المؤشرات كما في اللوحة المعتمدة، من اليمين: الإلغاء أولاً والإجمالي آخراً */
export const STUDY_GAUGE_ORDER: readonly StudyStageKey[] = [
  'cancelled',
  'startOrdered',
  'responded',
  'assigned',
  'awaitingAssignment',
  'delivered',
];
