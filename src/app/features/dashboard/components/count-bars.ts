import { Component, computed, input } from '@angular/core';
import { DashboardCountItem } from '../data-access/dashboard.models';

/**
 * أعمدة أفقية لسلسلة واحدة (مقدار) — لون واحد وقيم مكتوبة بجانب كل عمود، فلا حاجة لمفتاح ألوان.
 * تُستخدم للموظفين حسب الدور (عدد) وللإجازات حسب النوع (أيام).
 */
@Component({
  selector: 'app-count-bars',
  template: `
    @if (items().length) {
      <ul class="bars" role="list">
        @for (item of items(); track item.label) {
          <li class="bar-row" [attr.title]="translate()(item.label) + ': ' + valueText(item)">
            <span class="bar-label">{{ translate()(item.label) }}</span>
            <span class="bar-track" aria-hidden="true"><span class="bar-fill" [style.width.%]="percent(item)"></span></span>
            <span class="bar-value">{{ valueText(item) }}@if (mode() === 'days') { <small>{{ item.count }} طلب</small> }</span>
          </li>
        }
      </ul>
    } @else {
      <p class="empty-inline">{{ emptyText() }}</p>
    }`,
  styles: [
    `
    .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .bar-row { display: grid; grid-template-columns: minmax(110px, 200px) 1fr 90px; align-items: center; gap: 14px; padding: 6px 8px; border-radius: var(--radius-sm); }
    .bar-row:hover { background: var(--surface-alt); }
    .bar-label { font-size: var(--text-base); font-weight: 700; color: var(--ink-700); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar-track { height: 10px; background: var(--ink-100); border-radius: 4px; overflow: hidden; }
    .bar-fill { display: block; height: 100%; min-width: 4px; background: var(--brand-600); border-radius: 4px; }
    .bar-value { font-size: var(--text-base); font-weight: 800; color: var(--ink-900); white-space: nowrap; text-align: left; font-variant-numeric: tabular-nums; }
    .bar-value small { display: block; font-size: var(--text-xs); font-weight: 600; color: var(--ink-400); }
    .empty-inline { margin: 0; padding: 18px; text-align: center; color: var(--ink-400); font-size: var(--text-base); border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }
  `,
  ],
})
export class CountBars {
  items = input.required<DashboardCountItem[]>();
  /** count: عدد (مثل الموظفين) — days: أيام مع عدد الطلبات تحتها */
  mode = input<'count' | 'days'>('count');
  unit = input('');
  emptyText = input('لا توجد بيانات');
  translate = input<(label: string) => string>((label) => label);
  private max = computed(() => Math.max(1, ...this.items().map((i) => this.value(i))));
  private value(i: DashboardCountItem) {
    return this.mode() === 'days' ? i.days : i.count;
  }
  percent(i: DashboardCountItem) {
    return (this.value(i) / this.max()) * 100;
  }
  valueText(i: DashboardCountItem) {
    return `${this.value(i)} ${this.mode() === 'days' ? 'يوم' : this.unit()}`.trim();
  }
}
