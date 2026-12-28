import { Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '@shared/ui/icon';
import { ContractStatus, SupervisionContract } from '../../data-access/supervision.models';

interface Step {
  label: string;
  date: string | null;
  state: 'done' | 'current' | 'next' | 'stopped';
}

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
  imports: [DatePipe, Icon],
  template: `
    <ol aria-label="سير العقد">
      @for (s of steps(); track s.label) {
        <li [class]="s.state" [attr.aria-current]="s.state === 'current' ? 'step' : null">
          <span class="dot">@if (s.state === 'done') { <app-icon name="checkmark" [size]="13" /> } @else if (s.state === 'stopped') { <app-icon name="xmark" [size]="13" /> }</span>
          <span class="label">{{ s.label }}</span>
          <span class="date">{{ s.date ? (s.date | date:'yyyy/MM/dd') : '' }}</span>
        </li>
      }
    </ol>`,
  styles: [
    `
    ol { list-style: none; margin: 0; padding: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); }
    li { position: relative; display: grid; justify-items: center; gap: 4px; text-align: center; min-width: 0; }
    li + li::before { content: ''; position: absolute; top: 12px; inset-inline-end: calc(50% + 15px); inline-size: calc(100% - 30px); height: 2px; background: var(--separator); }
    li.done + li::before { background: var(--brand-500); }
    .dot { display: grid; place-items: center; inline-size: 26px; block-size: 26px; box-sizing: border-box; border: 2px solid var(--separator); border-radius: 50%; background: var(--surface); }
    .done .dot { border-color: var(--brand-500); background: var(--brand-500); color: var(--on-brand); }
    .current .dot { border-color: var(--brand-500); box-shadow: 0 0 0 4px var(--brand-100); }
    .stopped .dot { border-color: var(--danger-500); color: var(--danger-700); }
    .label { font-size: var(--text-md); color: var(--ink-600); overflow-wrap: anywhere; }
    .done .label { color: var(--ink-800); }
    .current .label { font-weight: 700; color: var(--ink-900); }
    .stopped .label { font-weight: 700; color: var(--danger-700); }
    .date { min-height: 1.4em; font-size: var(--text-xs); color: var(--ink-500); font-variant-numeric: tabular-nums; }
    @media (max-width: 620px) {
      ol { grid-auto-flow: row; gap: 10px; }
      li { grid-template-columns: 26px 1fr auto; align-items: center; justify-items: start; gap: 10px; }
      li + li::before { top: -12px; inset-inline-start: 12px; inset-inline-end: auto; inline-size: 2px; height: 14px; }
    }
  `,
  ],
})
export class ContractStepper {
  contract = input.required<SupervisionContract>();

  steps = computed<Step[]>(() => {
    const c = this.contract();
    const closed = CLOSED.includes(c.status);
    const dates = [null, c.contractDate, c.certifiedDate, c.commencementDate, c.actualEndDate];
    // العقد المقفل: بقدر ما سُجّل من تواريخه
    const reached = closed
      ? Math.max(1, ...dates.map((d, i) => (d ? i + 1 : 0)))
      : (REACHED[c.status] ?? 0);
    const steps = LABELS.map((label, i): Step => {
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
