import { Component, computed, input } from '@angular/core';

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
  styles: [
    `
    :host { display: block; min-width: 0; }
    .gauge { height: 100%; box-sizing: border-box; display: grid; justify-items: center; align-content: start; gap: 14px; text-align: center; padding: 16px 12px 18px; }
    .g-label { font-size: var(--text-base); font-weight: 700; color: var(--ink-800); line-height: 1.5; }
    .g-arc { position: relative; width: min(100%, 170px); aspect-ratio: 2 / 1; }
    .g-ring {
      position: absolute; inset: 0; border-radius: 999px 999px 0 0;
      background: conic-gradient(from -90deg at 50% 100%, var(--fill) calc(var(--share) * .5turn), var(--study-gauge-track) 0 .5turn, transparent 0);
      -webkit-mask: radial-gradient(circle at 50% 100%, transparent 45.5%, black 46%);
      mask: radial-gradient(circle at 50% 100%, transparent 45.5%, black 46%);
    }
    .g-value { position: absolute; inset-inline: 0; bottom: 2px; font-size: var(--text-5xl); font-weight: 300; line-height: 1; color: var(--ink-700); font-variant-numeric: tabular-nums; }
  `,
  ],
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
    return s > 0 ? Math.max(s, 0.015) : 0;
  });
  tip = computed(() => `${this.label()}: ${this.value()}`);
}
