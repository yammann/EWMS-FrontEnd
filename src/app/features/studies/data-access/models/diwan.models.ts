/** فرع الدراسات المركزية — معاملة الديوان DWN (تطابق StudyDiwanTransaction وStudyDiwanStage في الخادم) */
import type { StudyDocumentBase } from './documents.models';

/** أين المعاملة ومن عليه الخطوة؛ status يبقى كباقي المستندات */
export const StudyDiwanStage = {
  Registering: 1,
  AtBranchHead: 2,
  ReturnedToDiwan: 3,
  CentralApproved: 4,
  CentralRejected: 5,
  PlanningRevision: 6,
  TechnicalRevision: 7,
  ReadyToResend: 8,
  Cancelled: 9,
} as const;
export type StudyDiwanStage = (typeof StudyDiwanStage)[keyof typeof StudyDiwanStage];

export const DIWAN_STAGES: Record<StudyDiwanStage, string> = {
  1: 'لدى الديوان',
  2: 'بانتظار رئيس الفرع',
  3: 'معادة إلى الديوان للتصحيح',
  4: 'موافقة مركزية',
  5: 'رفض مركزي — بانتظار مدير المشاريع',
  6: 'تعديل تخطيطي لدى مدير المشاريع',
  7: 'تعديل فني لدى القسم المتابع',
  8: 'جاهزة لصادر جديد',
  9: 'ملغاة',
};

/** ما يُعرض مكان رقم الرد المركزي: «رد شفهي» للرد بلا رقم */
export function diwanReplyNumber(x: {
  replyNumber: string | null;
  replyIsVerbal?: boolean;
}): string | null {
  return x.replyIsVerbal ? 'رد شفهي' : x.replyNumber;
}

/** قرار الديوان المركزي كما يحدده رئيس الفرع عند الإحالة */
export const StudyDiwanDecision = { Approved: 1, Rejected: 2 } as const;
export type StudyDiwanDecision = (typeof StudyDiwanDecision)[keyof typeof StudyDiwanDecision];
/** تعديل الرد بعد الرفض المركزي: يختاره مدير المشاريع */
export const StudyDiwanRevision = { Planning: 1, Technical: 2 } as const;
export type StudyDiwanRevision = (typeof StudyDiwanRevision)[keyof typeof StudyDiwanRevision];

/** جولة مغلقة: صف لكل إحالة من رئيس الفرع */
export interface StudyDiwanRound {
  roundNumber: number;
  dispatchNumber: string;
  dispatchDate: string;
  /** فارغ للرد الشفهي */
  replyNumber: string | null;
  replyDate: string;
  /** رد شفهي: بلا رقم ولا صورة كتاب */
  replyIsVerbal?: boolean;
  centralDecision: StudyDiwanDecision;
  centralDecisionName: string;
  referredByName: string;
  referredAt: string;
  referralNote: string | null;
  revisionKind: StudyDiwanRevision | null;
  revisionKindName: string | null;
  revisionByName: string | null;
  revisionAt: string | null;
  revisionReason: string | null;
}

export interface StudyDiwanTransaction extends StudyDocumentBase {
  id: number;
  transactionNumber: string;
  responseId: number;
  responseNumber: string;
  responseStatus: number;
  assignmentId: number;
  assignmentNumber: string;
  projectCode: string | null;
  requestId: number;
  branchId: number;
  branchName: string;
  mainBeneficiary: string;
  subBeneficiary?: string | null;
  recommendation: number;
  recommendationName: string;
  dispatchNumber: string;
  dispatchDate: string;
  replyNumber: string | null;
  replyDate: string | null;
  /** رد شفهي: بلا رقم ولا صورة كتاب (الجولة الحالية) */
  replyIsVerbal?: boolean;
  centralDecision: StudyDiwanDecision | null;
  centralDecisionName: string | null;
  notes: string | null;
  stage: StudyDiwanStage;
  stageName: string;
  roundNumber: number;
  rounds: StudyDiwanRound[];
  canCreateStartOrder: boolean;
  canRefer: boolean;
  canReturn: boolean;
  canRequestRevision: boolean;
}

/** نموذج موظف الديوان: يُرسل كاملاً في كل حفظ، بلا قرار */
export interface StudyDiwanInput {
  responseId: number;
  dispatchNumber: string;
  dispatchDate: string;
  replyNumber?: string | null;
  replyDate?: string | null;
  replyIsVerbal?: boolean;
  notes?: string | null;
  rowVersion?: string | null;
}
export interface StudyDiwanFilter {
  diwanStage?: StudyDiwanStage | null;
  search?: string | null;
  page?: number;
  pageSize?: number;
}
