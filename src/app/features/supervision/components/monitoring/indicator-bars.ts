import { Component, computed, input } from '@angular/core';
import { SupervisionIndicator } from '../../data-access/supervision.models';
import { indicatorValue } from '../../utils/indicator-format';

/** توزّع قيمة مؤشر: عمود أفقي لكل جزء بلون واحد، وقيمته وسابقتها مكتوبتان بجانبه */
@Component({
  selector: 'app-indicator-bars',
  template: `
    <ul>
      @for (b of bars(); track $index) {
        <li>
          <span class="label">{{ b.label }}</span>
          <span class="track" aria-hidden="true">@if (b.width) { <span class="fill" [style.width.%]="b.width"></span> }</span>
          <span class="value"><strong>{{ b.value }}</strong>@if (b.previous !== null) { <small>السابقة: {{ b.previous }}</small> }</span>
        </li>
      }
    </ul>`,
  styles: [
    `
    ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
    li { display: grid; grid-template-columns: minmax(120px, 240px) minmax(60px, 1fr) minmax(110px, auto); align-items: center; gap: 14px; }
    .label { color: var(--ink-700); font-size: var(--text-base); overflow-wrap: anywhere; }
    .track { height: 10px; border-radius: 4px; background: var(--fill); overflow: hidden; }
    .fill { display: block; height: 100%; min-width: 3px; border-radius: 4px; background: var(--brand-600); }
    .value { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .value small { display: inline; margin-inline-start: 8px; color: var(--ink-500); font-size: var(--text-sm); }
    @media (max-width: 620px) {
      li { grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; }
      .track { grid-column: 1 / -1; grid-row: 2; }
    }
  `,
  ],
})
export class IndicatorBars {
  indicator = input.required<SupervisionIndicator>();

  bars = computed(() => {
    const i = this.indicator();
    // توزّع النسبة عددا طرفيها (أُرسلت، وأُعيدت) لا نسبتان
    const of = { unit: i.unit === 'percent' ? 'count' : i.unit, currency: i.currency } as const;
    const max = Math.max(0, ...i.items.map((item) => item.value));
    return i.items.map((item) => ({
      label: item.label,
      width: max && item.value > 0 ? (item.value / max) * 100 : 0,
      value: indicatorValue(of, item.value),
      previous: item.previous === null ? null : indicatorValue(of, item.previous),
    }));
  });
}
