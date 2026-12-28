import {
  DocumentStatus,
  SupervisionDocument,
  SupervisionSignature,
} from '../data-access/supervision.models';

/** قرار التوقيع (SupervisionApprovalDecision في الخادم) */
export const Decision = { Pending: 1, Approved: 2, ApprovedWithNotes: 3, Rejected: 4 } as const;

/** تواقيع بأي ترتيب فيما بينها، وتنتظر الخطوة التالية اكتمالها */
export interface SigningStep {
  step: number;
  title: string;
  /** waiting: لم يحن دورها. stopped: فيها رفض أوقف الوثيقة */
  state: 'done' | 'current' | 'waiting' | 'stopped';
  signatures: SupervisionSignature[];
}

const stepTitle = (rows: readonly SupervisionSignature[]) => {
  if (rows[0].isClearance) return 'مخالصات الأقسام';
  if (rows[0].kind === 2) return 'اللجنة';
  return rows[0].capacity;
};

/** التواقيع مجمّعة بخطواتها كما يرتبها الخادم، وحال كل خطوة */
export function signingSteps(
  doc: Pick<SupervisionDocument, 'status' | 'signatures'>,
): SigningStep[] {
  const numbers = [...new Set(doc.signatures.map((s) => s.step))].sort((a, b) => a - b);
  let reached = doc.status === DocumentStatus.PendingSignatures;
  return numbers.map((step) => {
    const signatures = doc.signatures.filter((s) => s.step === step);
    const done = signatures.every((s) => s.decision !== Decision.Pending);
    const rejected = signatures.some((s) => s.decision === Decision.Rejected);
    let state: SigningStep['state'] = 'waiting';
    if (done && !rejected) state = 'done';
    else if (rejected) state = 'stopped';
    else if (reached) state = 'current';
    if (state !== 'done') reached = false;
    return { step, title: stepTitle(signatures), state, signatures };
  });
}
