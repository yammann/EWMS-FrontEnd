import { SupervisionContractLimit } from './change-limit.models';

/** فرع الإشراف الهندسي — متابعة التعاقد: اللوحة، والمعاملات المنتظرة، والمؤشرات (نسخة من DTOs الباكاند EngineeringSupervision) */

export interface SupervisionStageCount {
  /** نفس قيمة status في قائمة العمليات أو العقود */
  status: number;
  statusName: string;
  count: number;
}

export interface SupervisionWaitingStep {
  step: number;
  stepName: string;
  count: number;
  late: number;
}

/** من تنتظره المعاملة */
export interface SupervisionResponsible {
  userId: number;
  name: string;
  /** صفة التوقيع أو العضوية؛ null = تنتظره الخطوة بصلاحيته */
  capacity: string | null;
}

/** معاملة تنتظر خطوة: عملية تعاقد، أو عقد لم يُباشَر، أو وثيقة تنتظر توقيعاً */
export interface SupervisionWaiting {
  /** SupervisionOwner: ‏10 عملية تعاقد، 2 عقد، 9 وثيقة */
  entityType: number;
  entityId: number;
  /** العقد قبل توقيعه قد يكون بلا رقم */
  number: string | null;
  title: string;
  branchId: number;
  branchName: string;
  /** فارغ لقراري لجنتي الفض */
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  tenderId: number | null;
  contractId: number | null;
  contractorName: string | null;
  /** الوثيقة التي تقف المعاملة عندها (محضر، كتاب ترسية، إخطار…) */
  documentId: number | null;
  documentKind: number | null;
  documentKindName: string | null;
  documentNumber: string | null;
  step: number;
  stepName: string;
  since: string;
  /** أيام الانتظار بالتقويم، ومهلة الخطوة من إعدادات الفرع */
  days: number;
  targetDays: number;
  isLate: boolean;
  /** خمسة أسماء على الأكثر؛ فارغة = لا أحد في الفرع يملك صلاحية هذه الخطوة */
  responsible: SupervisionResponsible[];
  responsibleTotal: number;
}

export interface SupervisionWaitingFilter {
  branchId?: number | null;
  projectId?: number | null;
  step?: number | null;
  lateOnly?: boolean | null;
  page?: number;
  pageSize?: number;
}

export interface SupervisionDeadline {
  kind: number;
  kindName: string;
  /** SupervisionOwner: ‏10 عملية تعاقد، 9 قرار لجنة الفض، 4 كفالة */
  entityType: number;
  entityId: number;
  number: string | null;
  title: string;
  branchId: number;
  /** فارغ لقراري لجنتي الفض */
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  dueDate: string;
  /** سالب = فات. والحكم من isOverdue: نهاية التقديم بساعتها، فقد تفوت اليوم وdaysLeft صفر */
  daysLeft: number;
  isOverdue: boolean;
}

/** التأمينات المحجوزة لنوع وعملة؛ لا تُجمع عملتان */
export interface SupervisionGuaranteeSummary {
  kind: number;
  kindName: string;
  currency: number;
  currencyName: string;
  heldCount: number;
  heldAmount: number;
  /** تنتهي ضمن مدة اللوحة وما زالت لازمة */
  expiringCount: number;
  expiringAmount: number;
  /** انتهت وما زالت لازمة */
  expiredCount: number;
  expiredAmount: number;
  /** انتهت الحاجة إليها ولم يُفرج عنها */
  releasableCount: number;
  releasableAmount: number;
}

/** لوحة قسم التعاقد كما هي الآن */
export interface SupervisionContractingDashboard {
  /** null = كل الفروع (نظرة المؤسسة) */
  branchId: number | null;
  branchName: string | null;
  asOf: string;
  /** كم يوماً إلى الأمام تشمل المواعيد والكفالات القريبة */
  horizonDays: number;
  /** كل حالة مفتوحة ولو كانت فارغة، بترتيب حدوثها؛ ومنها عمليات المشاريع المعلّقة */
  tenders: SupervisionStageCount[];
  tendersTotal: number;
  /** ما قبل المباشرة */
  contracts: SupervisionStageCount[];
  contractsTotal: number;
  waitingTotal: number;
  lateTotal: number;
  /** الخطوات التي فيها معاملات وحدها */
  waitingSteps: SupervisionWaitingStep[];
  /** أقدم عشر متأخرة */
  stalled: SupervisionWaiting[];
  /** خمسون على الأكثر، وما فات أولاً */
  deadlines: SupervisionDeadline[];
  deadlinesTotal: number;
  overdueDeadlines: number;
  guarantees: SupervisionGuaranteeSummary[];
  /** خمسون على الأكثر */
  changeLimits: SupervisionContractLimit[];
  changeLimitsTotal: number;
}

export interface SupervisionIndicatorItem {
  label: string;
  value: number;
  previous: number | null;
}

export interface SupervisionIndicator {
  /** مؤشر المبلغ يتكرر بمفتاحه لكل عملة */
  key: string;
  label: string;
  unit: 'count' | 'amount' | 'percent' | 'days';
  currency: number | null;
  currencyName: string | null;
  /** null = لا بيانات يُحسب منها */
  value: number | null;
  previous: number | null;
  /** null = السابقة صفر أو بلا بيانات */
  changePercent: number | null;
  /** رقم الآن، لا يتبع الفترة */
  isSnapshot: boolean;
  /** null = الزيادة لا حكم لها */
  higherIsBetter: boolean | null;
  items: SupervisionIndicatorItem[];
}

export interface SupervisionIndicatorSection {
  key: string;
  title: string;
  indicators: SupervisionIndicator[];
}

/** مؤشرات فترة مقارنةً بالتي قبلها. الأقسام والمؤشرات ونصوصها من الخادم، وبعضها يغيب بحسب الصلاحية والفلتر */
export interface SupervisionIndicators {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  branchId: number | null;
  branchName: string | null;
  sections: SupervisionIndicatorSection[];
}

export interface SupervisionIndicatorFilter {
  /** أول يوم وآخر يوم معاً (yyyy-MM-dd)، خمس سنوات على الأكثر؛ فارغان = الشهر الحالي */
  from?: string | null;
  to?: string | null;
  branchId?: number | null;
  projectId?: number | null;
  path?: number | null;
  contractorId?: number | null;
  requestingParty?: string | null;
}
