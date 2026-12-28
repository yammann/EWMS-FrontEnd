import {
  DocumentKind,
  DocumentStatus,
  SupervisionAcceptanceProgress,
  SupervisionAcceptanceStep,
} from '../data-access/supervision.models';

/** خطوة استلام كما تُعرض: حالها، وما يمنعها الآن */
export interface AcceptanceStepView {
  step: SupervisionAcceptanceStep;
  /** done مؤرشفة، current لها وثيقة لم تُؤرشف، stopped رُفضت، waiting لم تبدأ */
  state: 'done' | 'current' | 'stopped' | 'waiting';
  canAdd: boolean;
  /** لماذا لا تُضاف الآن؛ فارغ = لا مانع معروف */
  blocked: string;
}

/** محضر الاستلام يُبنى على قرار لجنته */
const COMMITTEE_OF: Record<number, { kind: number; missing: string }> = {
  [DocumentKind.ProvisionalAcceptance]: {
    kind: DocumentKind.ProvisionalCommittee,
    missing: 'يسبقه قرار لجنة الاستلام المؤقت',
  },
  [DocumentKind.FinalAcceptance]: {
    kind: DocumentKind.FinalCommittee,
    missing: 'يسبقه قرار لجنة الاستلام النهائي',
  },
};

/**
 * سبب لا يقوله الخادم في canCreate بعد: محضر بلا قرار لجنته، وغرامة على عقد لم يتأخر. وما سواهما (تقرير الكميات
 * اللازم للمطابقة) يقوله عند الحفظ.
 */
function missing(progress: SupervisionAcceptanceProgress, step: SupervisionAcceptanceStep) {
  const committee = COMMITTEE_OF[step.kind];
  if (committee) {
    const decision = progress.steps.find((s) => s.kind === committee.kind);
    return decision?.documentsCount ? '' : committee.missing;
  }
  const { actualEndDate, plannedEndDate } = progress.contract;
  if (step.kind === DocumentKind.Penalty && actualEndDate && plannedEndDate)
    return actualEndDate > plannedEndDate ? '' : 'لم يتأخر العقد عن موعده';
  return '';
}

export function acceptanceSteps(progress: SupervisionAcceptanceProgress): AcceptanceStepView[] {
  return progress.steps.map((step) => {
    let state: AcceptanceStepView['state'] = 'waiting';
    if (step.done) state = 'done';
    else if (step.status === DocumentStatus.Rejected) state = 'stopped';
    else if (step.documentsCount) state = 'current';
    const gap = step.canCreate ? missing(progress, step) : '';
    return { step, state, canAdd: step.canCreate && !gap, blocked: step.blockedReason ?? gap };
  });
}
