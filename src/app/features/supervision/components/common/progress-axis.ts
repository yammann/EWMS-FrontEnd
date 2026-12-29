import { Component, booleanAttribute, computed, input } from '@angular/core';
import { countAr } from '@core/utils/arabic-count';

const pointsAr = (n: number) =>
  countAr(n, { zero: '', one: 'نقطة واحدة', two: 'نقطتين', few: 'نقاط', many: 'نقطة' });

/**
 * المدة المنقضية والإنجاز شريطين على محور واحد: الفجوة بينهما هي التأخر الفعلي، فيُرى قبل قراءة أي رقم.
 * المحور يمتد بعد 100% لعقد تجاوز مدته، ويبقى خط 100% ظاهراً. مصغّر في القوائم (compact)، وبلا شريط مدة حين لا مدة
 * (متوسط إنجاز مشروع من عدة عقود).
 */
@Component({
  selector: 'app-progress-axis',
  template: `
    @if (elapsed() !== null) {
      @let e = elapsed() ?? 0;
      <div class="line">
        <span class="label">المدة</span>
        <span class="track" role="progressbar" aria-label="المنقضي من المدة" aria-valuemin="0" [attr.aria-valuemax]="scale()" [attr.aria-valuenow]="e">
          <span class="fill time" [class.over]="e > 100" [style.inline-size.%]="at(e)"></span>
          @if (e > 100) { <span class="limit" [style.inset-inline-start.%]="at(100)"></span> }
        </span>
        <span class="value" [class.late]="e > 100">{{ e }}%</span>
      </div>
    }
    <div class="line">
      <span class="label">الإنجاز</span>
      <span class="track" role="progressbar" aria-label="الإنجاز" aria-valuemin="0" [attr.aria-valuemax]="scale()" [attr.aria-valuenow]="done()">
        @if (gap() > 0) { <span class="gap" [style.inset-inline-start.%]="at(done())" [style.inline-size.%]="at(gap())"></span> }
        <span class="fill work" [style.inline-size.%]="at(done())"></span>
        @if ((elapsed() ?? 0) > 100) { <span class="limit" [style.inset-inline-start.%]="at(100)"></span> }
      </span>
      <span class="value">{{ progress() === null ? '—' : done() + '%' }}</span>
    </div>
    @if (!compact() && note()) { <p class="note" [class.late]="gap() > 0">{{ note() }}</p> }
  `,
  styles: [
    `
    :host { display: grid; gap: 8px; min-width: 0; }
    :host(.compact) { gap: 4px; min-width: 150px; }
    .line { display: grid; grid-template-columns: 4em minmax(0, 1fr) 3.6em; align-items: center; gap: 10px; }
    .label { color: var(--ink-500); font-size: var(--text-base); }
    .track { position: relative; height: 14px; border-radius: 4px; background: var(--fill-strong); overflow: hidden; }
    .fill, .gap, .limit { position: absolute; inset-block: 0; inset-inline-start: 0; }
    .fill { border-radius: 4px; transition: inline-size .3s var(--ease, ease); }
    .time { background: var(--ink-400); }
    .time.over { background: var(--danger-500); }
    .work { background: var(--brand-500); }
    .gap { background: repeating-linear-gradient(135deg, var(--warning-500) 0 2px, transparent 2px 6px); opacity: .7; }
    .limit { inline-size: 2px; background: var(--ink-900); }
    .value { font-size: var(--text-md); font-weight: 700; font-variant-numeric: tabular-nums; direction: ltr; text-align: end; }
    .value.late, .note.late { color: var(--danger-700); }
    .note { margin: 0; padding-inline-start: calc(4em + 10px); color: var(--ink-600); font-size: var(--text-base); }
    :host(.compact) .line { gap: 6px; grid-template-columns: 3.4em minmax(48px, 1fr) 3.2em; }
    :host(.compact) .label, :host(.compact) .value { font-size: var(--text-xs); }
    :host(.compact) .track { height: 6px; border-radius: 3px; }
    @media (prefers-reduced-motion: reduce) { .fill { transition: none; } }
  `,
  ],
  host: { '[class.compact]': 'compact()' },
})
export class ProgressAxis {
  /** المنقضي من المدة %؛ null = لم تبدأ، أو لا مدة واحدة */
  elapsed = input<number | null>(null);
  progress = input<number | null>(null);
  /** الإنجاز من محاضر حصر مؤرشفة (وإلا تقدير) */
  measured = input(false);
  compact = input(false, { transform: booleanAttribute });
  /** لماذا لا نسبة إنجاز، حين لا نسبة */
  missing = input('');

  protected done = computed(() => Math.round((this.progress() ?? 0) * 10) / 10);
  protected scale = computed(() => Math.max(100, this.elapsed() ?? 0, this.done()));
  /** نقاط الفرق حين يتأخر الإنجاز عن المدة */
  protected gap = computed(() => {
    const elapsed = this.elapsed();
    if (elapsed === null || this.progress() === null) return 0;
    return Math.round(elapsed - this.done());
  });
  protected note = computed(() => {
    const progress = this.progress();
    if (progress === null)
      return this.missing() || (this.elapsed() === null ? '' : 'لا نسبة إنجاز بعد');
    const source = this.measured() ? 'الإنجاز مقيس من محاضر الحصر' : 'الإنجاز تقديري';
    if (this.elapsed() === null) return source;
    const gap = this.gap();
    if (gap > 0) return `الإنجاز خلف المدة بـ ${pointsAr(gap)}. ${source}`;
    return gap < 0 ? `الإنجاز يسبق المدة بـ ${pointsAr(-gap)}. ${source}` : source;
  });

  protected at(value: number) {
    return (Math.max(0, value) / this.scale()) * 100;
  }
}
