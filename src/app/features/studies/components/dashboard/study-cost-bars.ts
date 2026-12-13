import { Component, computed, input } from '@angular/core';
import { niceStep, millions } from '../../utils/chart-scale';

/** توزع قيمة الكشوف التقديرية: أعمدة أفقية بالملايين ومحور سفلي */
@Component({
  selector: 'app-study-cost-bars',
  template: `
    @if (hasValues()) {
      <div class="chart" dir="ltr">
        <div class="plot">
          <div class="gridlines">@for (t of ticks(); track t) { <span [style.left.%]="100 * t / top()"></span> }</div>
          @for (item of sorted(); track item.key) {
            <div class="row" [attr.title]="item.name + ': ' + full()(item.value)">
              <span class="label">{{ item.name }}</span>
              <span class="track">
                <span class="bar" [style.width.%]="100 * item.value / top()"></span>
                <span class="val">{{ short(item.value) }}</span>
              </span>
            </div>
          }
        </div>
        <div class="axis">
          @for (t of ticks(); track t) { <span [style.left.%]="100 * t / top()">{{ short(t) }}</span> }
        </div>
      </div>
    } @else {
      <p class="empty-inline">{{ emptyText() }}</p>
    }`,
  styles: [
    `
    :host { display: block; }
    .chart { --label: 64px; display: grid; gap: 6px; }
    .plot { position: relative; display: grid; gap: 22px; padding-block: 8px; }
    .gridlines { position: absolute; top: 0; bottom: 0; left: var(--label); right: 0; }
    .gridlines span { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--ink-100); }
    .row { position: relative; z-index: 1; display: grid; grid-template-columns: var(--label) 1fr; align-items: center; }
    .label { font-size: var(--text-sm); color: var(--ink-600); text-align: right; padding-right: 8px; }
    .track { position: relative; height: 26px; display: flex; align-items: center; }
    .bar { display: block; height: 100%; min-width: 3px; background: var(--study-cost); }
    .val { position: absolute; left: 8px; font-size: var(--text-xs); color: var(--ink-700); font-variant-numeric: tabular-nums; }
    .axis { position: relative; height: 16px; margin-left: var(--label); font-size: var(--text-xs); color: var(--ink-500); }
    .axis span { position: absolute; transform: translateX(-50%); font-variant-numeric: tabular-nums; }
    .empty-inline { margin: 0; padding: 18px; text-align: center; color: var(--ink-400); font-size: var(--text-base); border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }
  `,
  ],
})
export class StudyCostBars {
  items = input.required<{ key: number; name: string; value: number }[]>();
  /** نص القيمة الكاملة في التلميح */
  full = input<(value: number) => string>((value) => String(value));
  emptyText = input('لا توجد بيانات');
  short = millions;

  sorted = computed(() => [...this.items()].sort((a, b) => b.value - a.value));
  hasValues = computed(() => this.items().some((i) => i.value > 0));
  private step = computed(() => niceStep(Math.max(...this.items().map((i) => i.value), 1), 4));
  top = computed(() =>
    Math.max(
      this.step(),
      Math.ceil(Math.max(...this.items().map((i) => i.value), 1) / this.step()) * this.step(),
    ),
  );
  ticks = computed(() => {
    const out: number[] = [];
    for (let t = 0; t <= this.top() + 1e-9; t += this.step()) out.push(t);
    return out;
  });
}
