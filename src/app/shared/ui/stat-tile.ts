import { Component, booleanAttribute, input } from '@angular/core';
import { Icon, IconName } from './icon';

export type StatTone = 'green' | 'blue' | 'purple' | 'orange' | 'red';

/**
 * بطاقة رقم واحد (إحصائية). الأيقونة: اسم من الأيقونات الموحّدة (`icon="users"`).
 * `hint` سطر وصف أسفل الرقم، و`live` نقطة خضراء قبله.
 * تُوضع البطاقات داخل `<section class="stat-row">` لتملأ السطر أيًّا كان عددها.
 */
@Component({
  selector: 'app-stat-tile',
  imports: [Icon],
  template: `
    <article class="stat-card tile tone-{{ tone() }}" [class.stat-alert]="alert()">
      <div class="tile-main">
        <span class="stat-label">{{ label() }}</span>
        <strong class="stat-value">{{ value() }}</strong>
        @if (hint() || live()) {
          <div class="stat-footer">
            @if (live()) { <span class="live-dot"></span> }
            <span class="stat-description">{{ hint() }}</span>
          </div>
        }
      </div>
      <span class="stat-icon {{ tone() }}" aria-hidden="true"><app-icon [name]="icon()" /></span>
    </article>`,
  styles: [
    `
    :host { display: block; min-width: 0; }

    .tile {
      --tone: var(--brand-600);
      height: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      padding: 20px 22px;
      isolation: isolate;
    }
    .tone-blue { --tone: var(--info-500); }
    .tone-purple { --tone: var(--purple-500); }
    .tone-orange { --tone: var(--warning-500); }
    .tone-red { --tone: var(--danger-600); }

    /* شريط لوني على حافة البداية + توهّج خفيف خلف الأيقونة */
    .tile::before {
      content: '';
      position: absolute;
      inset-block: 20px;
      inset-inline-start: 0;
      width: 3px;
      border-start-end-radius: 3px;
      border-end-end-radius: 3px;
      background: var(--tone);
    }
    .tile::after {
      content: '';
      position: absolute;
      z-index: -1;
      top: -70px;
      inset-inline-end: -60px;
      width: 180px;
      aspect-ratio: 1;
      border-radius: 50%;
      background: radial-gradient(closest-side, color-mix(in srgb, var(--tone) 13%, transparent), transparent);
    }

    .tile-main {
      min-width: 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      align-self: stretch;
    }
    .stat-label {
      color: var(--ink-500);
      font-size: var(--text-base);
      font-weight: 600;
      line-height: 1.5;
    }
    .stat-value {
      margin-top: 8px;
      font-size: var(--text-5xl);
      font-weight: 800;
      line-height: 1.15;
      overflow-wrap: anywhere;
    }
    .stat-footer {
      margin-top: auto;
      padding-top: 12px;
    }
    .stat-description { line-height: 1.5; }

    .stat-icon {
      flex-shrink: 0;
      width: 48px;
      height: 48px;
      border-radius: var(--radius-lg);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tone) 18%, transparent);
    }
    .stat-icon app-icon { width: 22px; height: 22px; }
    .stat-icon.orange { color: var(--warning-700); }

    .stat-alert {
      border-color: color-mix(in srgb, var(--tone) 40%, var(--border));
      background: linear-gradient(160deg, color-mix(in srgb, var(--tone) 6%, var(--surface)), var(--surface) 60%);
    }
    .stat-alert::before { inset-block: 0; border-radius: 0; }

    @media (max-width: 760px) {
      .tile { padding: 16px 18px; }
      .stat-value { font-size: var(--text-4xl); }
      .stat-icon { width: 42px; height: 42px; border-radius: var(--radius-md); }
      .stat-icon app-icon { width: 20px; height: 20px; }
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
}
