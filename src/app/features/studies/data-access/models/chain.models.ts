/** فرع الدراسات المركزية — السلسلة والتواقيع (من studies.models.ts؛ التعليق الشارح للنسخة هناك) */
import {
  StudyDecision,
  StudyDocumentStatus,
  StudyOwnerType,
  StudyProjectStatus,
  StudyQualityPhase,
} from './enums.models';
import { StudyDiwanDecision, StudyDiwanStage } from './diwan.models';

/** سلسلة الدراسة من الطلب إلى المشروع (في التفاصيل فقط) */
export interface StudyChain {
  requestId: number;
  requestNumber: string;
  requestStatus: StudyDocumentStatus;
  /** 2 = مسار التنسيق: الطلب ثم المشروع */
  track?: number;
  studyBranchName?: string;
  assignmentId: number | null;
  assignmentNumber: string | null;
  assignmentStatus: StudyDocumentStatus | null;
  responseId: number | null;
  responseStatus: StudyDocumentStatus | null;
  /** معاملة الديوان (فارغة ما لم تُنشأ) */
  diwanId?: number | null;
  diwanNumber?: string | null;
  diwanStatus?: number | null;
  diwanStage?: StudyDiwanStage | null;
  centralDecision?: StudyDiwanDecision | null;
  startOrderId: number | null;
  startOrderNumber: string | null;
  startOrderStatus: StudyDocumentStatus | null;
  projectId: number | null;
  projectCode: string | null;
  projectStatus: StudyProjectStatus | null;
  /** إصدار المشروع (فارغ بلا مشروع)؛ من الثاني يكتمل بتوقيع رئيس الفرع على ضبط الجودة بلا جدول ولا طباعة ولا تسليم — 2026-12-26 */
  projectVersion?: number | null;
  /**
   * خطوة المشروع (1 عمل الأقسام، 2 عند الجودة، 3 اعتمده، 4 أُكّد المخطط وينتظر الطباعة، 5 طُبعت وأُرشفت؛ فارغة بلا مشروع) —
   * لعقد الجودة والمخطط والطباعة والأرشفة وتسليم المشروع بعد المشروع (5 مع projectStatus مكتمل = سُلِّم)
   */
  projectQualityPhase?: StudyQualityPhase | null;
  /** أعاده ضبط الجودة إلى الأقسام ولم يُحَل بعد */
  projectQualityReturned?: boolean;
  /** اعتمده ضبط الجودة وينتظر توقيع رئيس الفرع (الخطوة 2) — 2026-12-12 */
  projectQualityAwaitingBranchHead?: boolean;
  /** اكتملت تواقيع الجدول الزمني لتنفيذ المشروع (الخطوة 4 بلا اكتمالها = قيد التوقيع) — 2026-12-10 */
  projectScheduleApproved?: boolean;
}

/** سطر توقيع؛ canDecide = يستطيع المستخدم التوقيع عليه الآن (الصفة والحد والترتيب) */
export interface StudyApproval {
  id: number;
  signerRole: number;
  signerRoleName: string;
  sortOrder: number;
  decision: StudyDecision;
  decisionName: string;
  signerUserId: number | null;
  signerName: string | null;
  jobTitle: string | null;
  hasSignature: boolean;
  decidedAt: string | null;
  note: string | null;
  canDecide: boolean;
  /** ما يمنع الاعتماد على سطر يستطيع المستخدم توقيعه (الرفض متاح)؛ اليوم: جزء الموقّع من إشعار الرد ناقص */
  blockedReason?: string | null;
}

/** سطر في «بانتظار توقيعي» */
export interface StudyApprovalQueueItem {
  approvalId: number;
  ownerType: StudyOwnerType;
  ownerTypeName: string;
  ownerId: number;
  ownerNumber: string;
  ownerTitle: string;
  signerRole: number;
  signerRoleName: string;
  sortOrder: number;
  branchId: number;
  branchName: string;
}

export interface StudyDecisionInput {
  decision: StudyDecision;
  note?: string | null;
}
