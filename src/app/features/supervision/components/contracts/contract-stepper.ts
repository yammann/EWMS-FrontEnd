import { Component, computed, input } from '@angular/core';
import { ContractStatus, SupervisionContract } from '../../data-access/supervision.models';
import { StepTrack, TrackStep } from '../common/step-track';

const CLOSED: readonly number[] = [ContractStatus.Terminated, ContractStatus.Cancelled];
const LABELS = ['إعداد', 'توقيع', 'تصديق', 'مباشرة', 'انتهاء الأعمال', 'استلام'];
/** عدد الخطوات المنجزة في كل حالة؛ التي بعدها هي الجارية */
const REACHED: Record<number, number> = {
  [ContractStatus.Preparing]: 0,
  [ContractStatus.AwaitingCertification]: 2,
  [ContractStatus.AwaitingCommencement]: 3,
  [ContractStatus.Running]: 4,
  [ContractStatus.WorksEnded]: 5,
  [ContractStatus.ProvisionallyAccepted]: 5,
  [ContractStatus.FinallyAccepted]: 6,
};

/**
 * سير العقد: إعداد، توقيع، تصديق، مباشرة، انتهاء، استلام. الخطوة المنجزة بتاريخها، والفسخ أو الإلغاء يوقف السير عند
 * آخر خطوة بلغها (تُعرف من تواريخه).
 */
@Component({
  selector: 'app-contract-stepper',
  imports: [StepTrack],
  template: `<app-step-track label="سير العقد" [steps]="steps()" />`,
})
export class ContractStepper {
  contract = input.required<SupervisionContract>();

  steps = computed<TrackStep[]>(() => {
    const c = this.contract();
    const closed = CLOSED.includes(c.status);
    const dates = [null, c.contractDate, c.certifiedDate, c.commencementDate, c.actualEndDate];
    // العقد المقفل: بقدر ما سُجّل من تواريخه
    const reached = closed
      ? Math.max(1, ...dates.map((d, i) => (d ? i + 1 : 0)))
      : (REACHED[c.status] ?? 0);
    const steps = LABELS.map((label, i): TrackStep => {
      const date = dates[i] ?? null;
      if (i < reached) return { label, date, state: 'done' };
      if (closed) return { label, date: null, state: 'next' };
      return { label, date, state: i === reached ? 'current' : 'next' };
    });
    if (closed)
      steps.splice(reached, steps.length - reached, {
        label: c.statusName,
        date: null,
        state: 'stopped',
      });
    // الاستلام المؤقت لا يُنهي السير
    else if (c.status === ContractStatus.ProvisionallyAccepted) steps[5]!.label = 'استلام مؤقت';
    return steps;
  });
}
