import { Component, computed, input, signal } from '@angular/core';
import { STUDY_STAGES, StudyDashboardBranch, StudyStageKey } from '../data-access/studies.models';

/* =====================================================
 * رسوم لوحة مؤشرات الدراسات، مطابقة للوحة المعتمدة (Power BI): مؤشر نصف دائري، أعمدة مكدسة عمودية،
 * مخطط دائري، وأعمدة أفقية. بلا مكتبة رسوم؛ الألوان من رموز --study-* و--geo-N في _tokens.scss.
 * محاور الرسوم من اليسار إلى اليمين كما في اللوحة المعتمدة (dir="ltr")، والنصوص عربية.
 * ===================================================== */

const percent = (part: number, whole: number, digits = 1) => {
  if (!whole) return '0%';
  const f = 10 ** digits;
  return `${Math.round((part / whole) * 100 * f) / f}%`;
};

/** خطوة محور «مقروءة» (1 أو 2 أو 5 × 10^n) بحيث لا تزيد العلامات عن steps تقريباً */
export function niceStep(max: number, steps: number): number {
  if (max <= 0) return 1;
  const raw = max / steps;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const n = raw / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/** مبلغ بالملايين كما في اللوحة المعتمدة: 182M */
export const millions = (value: number) => `${Math.round(value / 1_000_000).toLocaleString('en-US')}M`;

/** مؤشر نصف دائري: عنوان، قوس بنسبة القيمة من الإجمالي، والرقم في وسطه */
@Component({
  selector: 'app-study-gauge',
  template: `
    <article class="stat-card gauge" [attr.title]="tip()">
      <span class="g-label">{{ label() }}</span>
      <div class="g-arc" role="img" [attr.aria-label]="tip()">
        <span class="g-ring" [style.--share]="share()" [style.--fill]="color()"></span>
        <strong class="g-value">{{ value() }}</strong>
      </div>
    </article>`,
  styles: [`
    :host { display: block; min-width: 0; }
    .gauge { height: 100%; box-sizing: border-box; display: grid; justify-items: center; align-content: start; gap: 14px; text-align: center; padding: 16px 12px 18px; }
    .g-label { font-size: 13px; font-weight: 700; color: var(--ink-800); line-height: 1.5; }
    .g-arc { position: relative; width: min(100%, 170px); aspect-ratio: 2 / 1; }
    .g-ring {
      position: absolute; inset: 0; border-radius: 999px 999px 0 0;
      background: conic-gradient(from -90deg at 50% 100%, var(--fill) calc(var(--share) * .5turn), var(--study-gauge-track) 0 .5turn, transparent 0);
      -webkit-mask: radial-gradient(circle at 50% 100%, transparent 45.5%, black 46%);
      mask: radial-gradient(circle at 50% 100%, transparent 45.5%, black 46%);
    }
    .g-value { position: absolute; inset-inline: 0; bottom: 2px; font-size: 30px; font-weight: 300; line-height: 1; color: var(--ink-700); font-variant-numeric: tabular-nums; }
  `]
})
export class StudyGauge {
  label = input.required<string>();
  value = input.required<number>();
  /** أقصى المؤشر (إجمالي الدراسات) */
  max = input.required<number>();
  color = input.required<string>();

  /** حصة من 0 إلى 1؛ القيمة الصغيرة غير الصفرية تبقى ظاهرة */
  share = computed(() => {
    const s = this.max() ? Math.min(1, this.value() / this.max()) : 0;
    return s > 0 ? Math.max(s, .015) : 0;
  });
  tip = computed(() => `${this.label()}: ${this.value()}`);
}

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
  styles: [`
    :host { display: block; }
    .chart { display: grid; gap: 8px; }
    .plot { position: relative; height: 270px; margin-inline-start: 34px; }
    .grid { position: absolute; inset-inline: 0; border-top: 1px solid var(--ink-100); height: 0; }
    .grid i { position: absolute; inset-inline-end: calc(100% + 8px); top: -8px; font-style: normal; font-size: 11px; color: var(--ink-500); font-variant-numeric: tabular-nums; }
    .cols { position: absolute; inset: 0; display: flex; align-items: flex-end; justify-content: space-around; }
    .col { flex: 1; height: 100%; display: flex; align-items: flex-end; justify-content: center; }
    .stack { position: relative; width: min(56%, 46px); display: flex; flex-direction: column-reverse; gap: 2px; }
    .col-total { position: absolute; bottom: calc(100% + 4px); inset-inline: -20px; text-align: center; font-size: 11px; color: var(--ink-700); font-variant-numeric: tabular-nums; }
    .seg { flex-basis: 0; min-height: 2px; display: grid; place-items: center; overflow: hidden; transition: opacity .15s var(--ease); }
    .seg b { font-size: 11px; font-weight: 600; color: var(--surface); }
    .seg.ink-dark b { color: var(--ink-800); }
    .seg.faded { opacity: .3; }
    .xlabels { display: flex; justify-content: space-around; margin-inline-start: 34px; font-size: 12px; color: var(--ink-600); }
    .xlabels span { flex: 1; text-align: center; }
    .legend { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 14px; font-size: 11px; color: var(--ink-600); direction: ltr; }
    .legend li { display: inline-flex; align-items: center; gap: 5px; cursor: default; direction: rtl; flex-direction: row-reverse; }
    .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  `]
})
export class StudyStackedColumns {
  rows = input.required<StudyDashboardBranch[]>();
  stages = STUDY_STAGES;
  /** المرحلة التي يمر عليها المؤشر في المفتاح: تبقى ظاهرة وتخفت غيرها */
  focus = signal<StudyStageKey | null>(null);

  private max = computed(() => Math.max(1, ...this.rows().map(r => r.total)));
  private step = computed(() => niceStep(this.max(), 4));
  /** أعلى المحور: فوق أطول عمود بقليل ليتسع رقم الإجمالي */
  top = computed(() => this.max() * 1.1);
  ticks = computed(() => {
    const out: number[] = [];
    for (let t = 0; t <= this.top(); t += this.step()) out.push(t);
    return out;
  });
  /** الرقم داخل القطعة إذا اتسع لها (ارتفاع 16px تقريباً من 270) */
  fits(count: number) { return count / this.top() >= .06; }
}

interface PieSlice { key: number; name: string; value: number; color: string; path: string; tip: string; }
interface PieLabel { key: number; text: string; x: number; y: number; anchor: 'start' | 'end'; line: string; }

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
  styles: [`
    :host { display: block; }
    .pie { display: block; width: 100%; height: auto; max-height: 320px; overflow: visible; }
    path { stroke: var(--surface); stroke-width: 1.5; }
    path:hover { filter: brightness(.95); }
    .leader { fill: none; stroke: var(--ink-400); stroke-width: 1; }
    text { font-size: 11px; fill: var(--ink-600); font-family: var(--font-sans); }
    .empty-inline { margin: 0; padding: 18px; text-align: center; color: var(--ink-400); font-size: 13px; border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }
  `]
})
export class StudyPie {
  items = input.required<{ key: number; name: string; value: number; code: number }[]>();
  emptyText = input('لا توجد بيانات');

  private readonly cx = 180;
  private readonly cy = 140;
  private readonly r = 92;

  private sorted = computed(() => this.items().filter(i => i.value > 0).sort((a, b) => b.value - a.value));
  total = computed(() => this.sorted().reduce((s, i) => s + i.value, 0));
  summary = computed(() => this.sorted().map(i => `${i.name} ${percent(i.value, this.total(), 2)}`).join('، '));

  /** الزوايا بالراديان من أعلى الدائرة مع عقارب الساعة */
  private angles = computed(() => {
    let start = 0;
    return this.sorted().map(i => {
      const sweep = (i.value / this.total()) * Math.PI * 2;
      const a = { item: i, start, end: start + sweep };
      start += sweep;
      return a;
    });
  });

  private point(angle: number, radius: number) {
    return { x: this.cx + radius * Math.sin(angle), y: this.cy - radius * Math.cos(angle) };
  }

  slices = computed<PieSlice[]>(() => this.angles().map(({ item, start, end }) => {
    const color = `var(--geo-${item.code})`;
    const tip = `${item.name}: ${item.value} (${percent(item.value, this.total(), 2)})`;
    if (end - start >= Math.PI * 2 - 1e-6) {
      const { cx, cy, r } = this;
      return { key: item.key, name: item.name, value: item.value, color, tip, path: `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - .01} ${cy - r} Z` };
    }
    const a = this.point(start, this.r), b = this.point(end, this.r);
    const large = end - start > Math.PI ? 1 : 0;
    return { key: item.key, name: item.name, value: item.value, color, tip,
      path: `M ${this.cx} ${this.cy} L ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${this.r} ${this.r} 0 ${large} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)} Z` };
  }));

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
      const group = raw.filter(l => l.right === side).sort((a, b) => a.y - b.y);
      for (let i = 1; i < group.length; i++) group[i].y = Math.max(group[i].y, group[i - 1].y + 16);
      for (const l of group) {
        const endX = l.elbow.x + (side ? 14 : -14);
        out.push({
          key: l.item.key, text: `${l.item.name} ${percent(l.item.value, this.total(), 2)}`,
          x: endX + (side ? 4 : -4), y: l.y, anchor: side ? 'start' : 'end',
          line: `${l.edge.x.toFixed(1)},${l.edge.y.toFixed(1)} ${l.elbow.x.toFixed(1)},${l.y.toFixed(1)} ${endX.toFixed(1)},${l.y.toFixed(1)}`
        });
      }
    }
    return out;
  });
}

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
  styles: [`
    :host { display: block; }
    .chart { --label: 64px; display: grid; gap: 6px; }
    .plot { position: relative; display: grid; gap: 22px; padding-block: 8px; }
    .gridlines { position: absolute; top: 0; bottom: 0; left: var(--label); right: 0; }
    .gridlines span { position: absolute; top: 0; bottom: 0; border-left: 1px solid var(--ink-100); }
    .row { position: relative; z-index: 1; display: grid; grid-template-columns: var(--label) 1fr; align-items: center; }
    .label { font-size: 12px; color: var(--ink-600); text-align: right; padding-right: 8px; }
    .track { position: relative; height: 26px; display: flex; align-items: center; }
    .bar { display: block; height: 100%; min-width: 3px; background: var(--study-cost); }
    .val { position: absolute; left: 8px; font-size: 11px; color: var(--ink-700); font-variant-numeric: tabular-nums; }
    .axis { position: relative; height: 16px; margin-left: var(--label); font-size: 11px; color: var(--ink-500); }
    .axis span { position: absolute; transform: translateX(-50%); font-variant-numeric: tabular-nums; }
    .empty-inline { margin: 0; padding: 18px; text-align: center; color: var(--ink-400); font-size: 13px; border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }
  `]
})
export class StudyCostBars {
  items = input.required<{ key: number; name: string; value: number }[]>();
  /** نص القيمة الكاملة في التلميح */
  full = input<(value: number) => string>(value => String(value));
  emptyText = input('لا توجد بيانات');
  short = millions;

  sorted = computed(() => [...this.items()].sort((a, b) => b.value - a.value));
  hasValues = computed(() => this.items().some(i => i.value > 0));
  private step = computed(() => niceStep(Math.max(...this.items().map(i => i.value), 1), 4));
  top = computed(() => Math.max(this.step(), Math.ceil(Math.max(...this.items().map(i => i.value), 1) / this.step()) * this.step()));
  ticks = computed(() => {
    const out: number[] = [];
    for (let t = 0; t <= this.top() + 1e-9; t += this.step()) out.push(t);
    return out;
  });
}
