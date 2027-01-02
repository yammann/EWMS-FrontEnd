import { Component, computed, input } from '@angular/core';
import { SupervisionChangeLimit } from '../../data-access/supervision.models';
import { AmountPipe, PercentPipe } from '../../utils/supervision-format';

/** الزيادات والنواقص كلٌّ وحده أمام حد أوامر التغيير، فلا يخفي نقص كبير زيادة كبيرة */
@Component({
  selector: 'app-change-limit-bars',
  imports: [AmountPipe, PercentPipe],
  template: `
    @let l = limit();
    <div class="bars">
      @for (b of bars(); track b.label) {
        <div class="bar" [class.near]="b.near" [class.over]="b.over">
          <span>{{ b.label }}</span>
          <span class="track" role="img" [attr.aria-label]="b.label + ' ' + b.percent + '% من حد ' + l.limitPercent + '%'"><span [style.inline-size.%]="b.fill"></span></span>
          <strong class="num">{{ b.percent | percent: 2 }}<small class="num">{{ b.amount | amount: currency() }}</small></strong>
        </div>
      }
    </div>
    <p class="hint">الحد {{ l.limitPercent | percent: 2 }} من القيمة الأصلية، أي {{ l.limitValue | amount: currency() }} للزيادات ومثلها للنواقص.
      @if (l.isOver) { <strong class="late">تجاوزه أحدهما: يلزم قرار استثنائي معلَّل.</strong> } @else if (l.isNear) { <strong class="soon">اقترب من حده.</strong> }</p>`,
  styleUrls: ['../../styles/supervision.scss'],
  styles: [
    `
    :host { display: grid; gap: 8px; }
    .bars { display: grid; gap: 8px; }
    .bar { display: grid; grid-template-columns: 90px minmax(0, 1fr) minmax(130px, auto); gap: 12px; align-items: center; }
    .track { display: block; block-size: 8px; overflow: hidden; border-radius: 999px; background: var(--fill); }
    .track > span { display: block; block-size: 100%; border-radius: inherit; background: var(--brand-600); }
    .near .track > span { background: var(--warning); }
    .over .track > span { background: var(--danger); }
    strong { display: flex; gap: 8px; align-items: baseline; justify-content: flex-end; }
    small { color: var(--muted); font-size: var(--text-xs); font-weight: 400; }
  `,
  ],
})
export class ChangeLimitBars {
  limit = input.required<SupervisionChangeLimit>();
  currency = input.required<number>();

  bars = computed(() => {
    const l = this.limit();
    const bar = (label: string, percent: number, amount: number) => {
      const used = l.limitPercent ? percent / l.limitPercent : 0;
      return {
        label,
        percent,
        amount,
        fill: Math.min(100, used * 100),
        over: used > 1,
        near: used >= 0.8 && used <= 1,
      };
    };
    return [
      bar('الزيادات', l.increasePercent, l.increases),
      bar('النواقص', l.decreasePercent, l.decreases),
    ];
  });
}
