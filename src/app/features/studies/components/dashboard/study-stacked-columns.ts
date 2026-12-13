import { Component, computed, input, signal } from '@angular/core';
import {
  STUDY_STAGES,
  StudyDashboardBranch,
  StudyStageKey,
} from '../../data-access/studies.models';
import { niceStep } from '../../utils/chart-scale';

/** حالة التكاليف وفق الأفرع الجغرافية: عمود مكدس لكل فرع بمراحل الدراسات، والإجمالي فوقه */
@Component({
  selector: 'app-study-stacked-columns',
  template: `
    <div class="chart" dir="ltr">
      <div class="plot">
        @for (t of ticks(); track t) {
          <span class="grid" [style.bottom.%]="100 * t / top()"><i>{{ t }}</i></span>
        }
        <div class="cols">
          @for (b of rows(); track b.studyBranchId) {
            <div class="col">
              <div class="stack" [style.height.%]="100 * b.total / top()">
                @if (b.total) { <span class="col-total">{{ b.total }}</span> }
                @for (s of stages; track s.key) {
                  @if (b.counts[s.key]) {
                    <span class="seg" [class.faded]="focus() && focus() !== s.key" [class.ink-dark]="s.ink === 'dark'"
                      [style.flex-grow]="b.counts[s.key]" [style.background]="s.color"
                      [attr.title]="b.name + ' — ' + s.label + ': ' + b.counts[s.key]">
                      @if (fits(b.counts[s.key])) { <b>{{ b.counts[s.key] }}</b> }
                    </span>
                  }
                }
              </div>
            </div>
          }
        </div>
      </div>
      <div class="xlabels">
        @for (b of rows(); track b.studyBranchId) { <span>{{ b.name }}</span> }
      </div>
      <ul class="legend" aria-label="مفتاح المراحل">
        @for (s of stages; track s.key) {
          <li (mouseenter)="focus.set(s.key)" (mouseleave)="focus.set(null)">
            <span class="dot" [style.background]="s.color"></span>{{ s.label }}
          </li>
        }
      </ul>
    </div>`,
  styles: [
    `
    :host { display: block; }
    .chart { display: grid; gap: 8px; }
    .plot { position: relative; height: 270px; margin-inline-start: 34px; }
    .grid { position: absolute; inset-inline: 0; border-top: 1px solid var(--ink-100); height: 0; }
    .grid i { position: absolute; inset-inline-end: calc(100% + 8px); top: -8px; font-style: normal; font-size: var(--text-xs); color: var(--ink-500); font-variant-numeric: tabular-nums; }
    .cols { position: absolute; inset: 0; display: flex; align-items: flex-end; justify-content: space-around; }
    .col { flex: 1; height: 100%; display: flex; align-items: flex-end; justify-content: center; }
    .stack { position: relative; width: min(56%, 46px); display: flex; flex-direction: column-reverse; gap: 2px; }
    .col-total { position: absolute; bottom: calc(100% + 4px); inset-inline: -20px; text-align: center; font-size: var(--text-xs); color: var(--ink-700); font-variant-numeric: tabular-nums; }
    .seg { flex-basis: 0; min-height: 2px; display: grid; place-items: center; overflow: hidden; transition: opacity .15s var(--ease); }
    .seg b { font-size: var(--text-xs); font-weight: 600; color: var(--surface); }
    .seg.ink-dark b { color: var(--ink-800); }
    .seg.faded { opacity: .3; }
    .xlabels { display: flex; justify-content: space-around; margin-inline-start: 34px; font-size: var(--text-sm); color: var(--ink-600); }
    .xlabels span { flex: 1; text-align: center; }
    .legend { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 14px; font-size: var(--text-xs); color: var(--ink-600); direction: ltr; }
    .legend li { display: inline-flex; align-items: center; gap: 5px; cursor: default; direction: rtl; flex-direction: row-reverse; }
    .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  `,
  ],
})
export class StudyStackedColumns {
  rows = input.required<StudyDashboardBranch[]>();
  stages = STUDY_STAGES;
  /** المرحلة التي يمر عليها المؤشر في المفتاح: تبقى ظاهرة وتخفت غيرها */
  focus = signal<StudyStageKey | null>(null);

  private max = computed(() => Math.max(1, ...this.rows().map((r) => r.total)));
  private step = computed(() => niceStep(this.max(), 4));
  /** أعلى المحور: فوق أطول عمود بقليل ليتسع رقم الإجمالي */
  top = computed(() => this.max() * 1.1);
  ticks = computed(() => {
    const out: number[] = [];
    for (let t = 0; t <= this.top(); t += this.step()) out.push(t);
    return out;
  });
  /** الرقم داخل القطعة إذا اتسع لها (ارتفاع 16px تقريباً من 270) */
  fits(count: number) {
    return count / this.top() >= 0.06;
  }
}
