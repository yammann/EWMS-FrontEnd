import { Component, computed, input } from '@angular/core';
import { percent } from '../../utils/chart-scale';

interface PieSlice {
  key: number;
  name: string;
  value: number;
  color: string;
  path: string;
  tip: string;
}

interface PieLabel {
  key: number;
  text: string;
  x: number;
  y: number;
  anchor: 'start' | 'end';
  line: string;
}

/** المشاريع التي تم تسليمها حسب الأفرع الجغرافية: مخطط دائري بتسميات خارجية (الاسم والنسبة) */
@Component({
  selector: 'app-study-pie',
  template: `
    @if (total()) {
      <svg class="pie" viewBox="0 0 360 280" role="img" [attr.aria-label]="summary()" dir="ltr">
        @for (s of slices(); track s.key) {
          <path [attr.d]="s.path" [attr.fill]="s.color"><title>{{ s.tip }}</title></path>
        }
        @for (l of labels(); track l.key) {
          <polyline class="leader" [attr.points]="l.line" />
          <text [attr.x]="l.x" [attr.y]="l.y" [attr.text-anchor]="l.anchor" dominant-baseline="middle">{{ l.text }}</text>
        }
      </svg>
    } @else {
      <p class="empty-inline">{{ emptyText() }}</p>
    }`,
  styles: [
    `
    :host { display: block; }
    .pie { display: block; width: 100%; height: auto; max-height: 320px; overflow: visible; }
    path { stroke: var(--surface); stroke-width: 1.5; }
    path:hover { filter: brightness(.95); }
    .leader { fill: none; stroke: var(--ink-400); stroke-width: 1; }
    text { font-size: var(--text-xs); fill: var(--ink-600); font-family: var(--font-sans); }
    .empty-inline { margin: 0; padding: 18px; text-align: center; color: var(--ink-400); font-size: var(--text-base); border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }
  `,
  ],
})
export class StudyPie {
  items = input.required<{ key: number; name: string; value: number; code: number }[]>();
  emptyText = input('لا توجد بيانات');

  private readonly cx = 180;
  private readonly cy = 140;
  private readonly r = 92;

  private sorted = computed(() =>
    this.items()
      .filter((i) => i.value > 0)
      .sort((a, b) => b.value - a.value),
  );
  total = computed(() => this.sorted().reduce((s, i) => s + i.value, 0));
  summary = computed(() =>
    this.sorted()
      .map((i) => `${i.name} ${percent(i.value, this.total(), 2)}`)
      .join('، '),
  );

  /** الزوايا بالراديان من أعلى الدائرة مع عقارب الساعة */
  private angles = computed(() => {
    let start = 0;
    return this.sorted().map((i) => {
      const sweep = (i.value / this.total()) * Math.PI * 2;
      const a = { item: i, start, end: start + sweep };
      start += sweep;
      return a;
    });
  });

  private point(angle: number, radius: number) {
    return { x: this.cx + radius * Math.sin(angle), y: this.cy - radius * Math.cos(angle) };
  }

  slices = computed<PieSlice[]>(() =>
    this.angles().map(({ item, start, end }) => {
      const color = `var(--geo-${item.code})`;
      const tip = `${item.name}: ${item.value} (${percent(item.value, this.total(), 2)})`;
      if (end - start >= Math.PI * 2 - 1e-6) {
        const { cx, cy, r } = this;
        return {
          key: item.key,
          name: item.name,
          value: item.value,
          color,
          tip,
          path: `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`,
        };
      }
      const a = this.point(start, this.r),
        b = this.point(end, this.r);
      const large = end - start > Math.PI ? 1 : 0;
      return {
        key: item.key,
        name: item.name,
        value: item.value,
        color,
        tip,
        path: `M ${this.cx} ${this.cy} L ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${this.r} ${this.r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)} Z`,
      };
    }),
  );

  /** تسمية خارج كل قطعة بخط إرشاد، وتُباعد عمودياً في كل جانب حتى لا تتراكب */
  labels = computed<PieLabel[]>(() => {
    const raw = this.angles().map(({ item, start, end }) => {
      const mid = (start + end) / 2;
      const edge = this.point(mid, this.r);
      const elbow = this.point(mid, this.r + 14);
      const right = Math.sin(mid) >= 0;
      return { item, edge, elbow, right, y: elbow.y };
    });
    const out: PieLabel[] = [];
    for (const side of [true, false]) {
      const group = raw.filter((l) => l.right === side).sort((a, b) => a.y - b.y);
      for (let i = 1; i < group.length; i++) group[i].y = Math.max(group[i].y, group[i - 1].y + 16);
      for (const l of group) {
        const endX = l.elbow.x + (side ? 14 : -14);
        out.push({
          key: l.item.key,
          text: `${l.item.name} ${percent(l.item.value, this.total(), 2)}`,
          x: endX + (side ? 4 : -4),
          y: l.y,
          anchor: side ? 'start' : 'end',
          line: `${l.edge.x.toFixed(1)},${l.edge.y.toFixed(1)} ${l.elbow.x.toFixed(1)},${l.y.toFixed(1)} ${endX.toFixed(1)},${l.y.toFixed(1)}`,
        });
      }
    }
    return out;
  });
}
