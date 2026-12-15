import { Component, booleanAttribute, computed, input } from '@angular/core';
import { Icon, IconName } from './icon';

export type StatTone = 'green' | 'blue' | 'purple' | 'orange' | 'red';

/**
 * بطاقة رقم واحد (إحصائية) على شكل ملف أرشيف: العنوان والأيقونة على لسان الملف، والرقم في جسمه.
 * الأيقونة اسم من الأيقونات الموحّدة (`icon="users"`)، و`hint` سطر وصف أسفل الرقم، و`live` نقطة خضراء قبله.
 * اللون يحمل معنى فقط: البطاقات بلون الثيم، و`tone="red"` (متأخرة/هامة) بلون الخطر،
 * و`alert` يُبرز الرقم والعنوان بلون البطاقة (مثل وجود متأخرات أو طلبات بانتظار القرار).
 * تُوضع البطاقات داخل `<section class="stat-row">` لتملأ السطر أيًّا كان عددها.
 */
@Component({
  selector: 'app-stat-tile',
  imports: [Icon],
  template: `
    <article class="folder" [class.tile-danger]="danger()" [class.stat-alert]="alert()">
      <div class="tab">
        <span class="stat-icon" aria-hidden="true"><app-icon [name]="icon()" /></span>
        <span class="stat-label">{{ label() }}</span>
      </div>
      <div class="body">
        <strong class="stat-value">{{ value() }}</strong>
        @if (hint() || live()) {
          <div class="stat-footer">
            @if (live()) { <span class="live-dot"></span> }
            <span class="stat-description">{{ hint() }}</span>
          </div>
        }
      </div>
    </article>`,
  styles: [
    `
    :host { display: block; min-width: 0; }

    .folder {
      --tone: var(--brand-600);
      --tab-h: 38px;
      --fillet: 14px;
      height: 100%;
      display: flex;
      flex-direction: column;
      /* ظل واحد للسان والجسم معاً حتى يُقرآ شكلاً واحداً */
      filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.04)) drop-shadow(0 6px 14px rgba(0, 0, 0, 0.05));
    }
    /* اسم خاص بالبطاقة: الصنف العام .danger في _controls.scss يلوّن الخلفية كاملة */
    .tile-danger { --tone: var(--danger-600); }

    /* لسان الملف: في بداية السطر، وتقوّسه السفلي يصله بجسم الملف */
    .tab {
      position: relative;
      align-self: flex-start;
      max-width: calc(100% - var(--fillet));
      height: var(--tab-h);
      display: flex;
      align-items: center;
      gap: 8px;
      padding-inline: 18px 22px;
      background: var(--surface);
      border-start-start-radius: var(--radius-lg);
      border-start-end-radius: var(--radius-lg);
    }
    .tab::after {
      content: '';
      position: absolute;
      bottom: 0;
      inset-inline-end: calc(var(--fillet) * -1);
      width: var(--fillet);
      height: var(--fillet);
      background: radial-gradient(circle at 0 0, transparent calc(var(--fillet) - 0.5px), var(--surface) var(--fillet));
    }
    :host-context([dir='ltr']) .tab::after {
      background: radial-gradient(circle at 100% 0, transparent calc(var(--fillet) - 0.5px), var(--surface) var(--fillet));
    }
    .stat-icon {
      display: grid;
      place-items: center;
      flex-shrink: 0;
      width: auto;
      height: auto;
      color: var(--tone);
      background: none;
    }
    .stat-icon app-icon { width: 17px; height: 17px; }
    .stat-label {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--ink-700);
      font-size: var(--text-md);
      font-weight: 400;
    }

    /* جسم الملف: خط بلون البطاقة في أعلاه، والرقم ثم الوصف */
    .body {
      flex: 1;
      display: flex;
      flex-direction: column;
      padding: 18px 22px 20px;
      background: var(--surface);
      border-top: 2px solid var(--tone);
      border-start-end-radius: var(--radius-xl);
      border-end-start-radius: var(--radius-xl);
      border-end-end-radius: var(--radius-xl);
    }
    .stat-value {
      color: var(--ink-900);
      font-size: var(--text-5xl);
      font-weight: 700;
      line-height: 1.1;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      overflow-wrap: anywhere;
    }
    .stat-footer { margin-top: auto; padding-top: 12px; }
    .stat-description { color: var(--ink-500); font-size: var(--text-sm); line-height: 1.5; }

    .stat-alert .stat-label,
    .stat-alert .stat-value,
    .stat-alert .stat-description { color: var(--tone); }

    @media (max-width: 760px) {
      .folder { --tab-h: 34px; --fillet: 12px; }
      .tab { padding-inline: 14px 16px; }
      .body { padding: 14px 16px 16px; }
      .stat-value { font-size: var(--text-4xl); }
    }
  `,
  ],
})
export class StatTile {
  label = input.required<string>();
  value = input.required<string | number>();
  hint = input('');
  icon = input.required<IconName>();
  tone = input<StatTone>('green');
  /** إبراز البطاقة (مثل وجود طلبات بانتظار القرار) */
  alert = input(false);
  /** نقطة «متاح» قبل الوصف */
  live = input(false, { transform: booleanAttribute });

  protected danger = computed(() => this.tone() === 'red');
}
