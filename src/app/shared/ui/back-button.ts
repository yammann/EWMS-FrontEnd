import { Component, computed, inject, input } from '@angular/core';
import { NavHistory } from '@core/services/nav-history.service';
import { Icon } from '@shared/ui/icon';

/**
 * زر «رجوع» الموحّد — مكان واحد ثابت: أول عنصر في الشريط العلوي للتخطيط، وأول زر في شريط صفحات الطباعة.
 * يظهر فقط في المسارات التي تعلن `data.back` (أو عند تمرير `fallback`).
 */
@Component({
  selector: 'app-back-button',
  imports: [Icon],
  template: `
    @if (target(); as t) {
      <button type="button" class="back-btn" (click)="nav.back(t)" aria-label="رجوع"><span class="back-icon"><app-icon name="back" /></span><span>رجوع</span></button>
    }`,
  // نفس تصميم زر مواقيت الصلاة وأزرار الشريط العلوي: خلفية شفافة، ودائرة ملوّنة 32px خلف الأيقونة
  styles: [
    `
    :host { display: contents; }
    .back-btn { --tone: var(--brand-600); display: inline-flex; align-items: center; gap: 8px; height: 42px; min-height: 0; padding: 0 5px 0 14px; border: 0; border-radius: var(--radius-full, 999px); background: transparent; color: var(--ink-900); font: inherit; font-size: var(--text-md); font-weight: 700; cursor: pointer; filter: none; transition: background .25s var(--ease, ease); }
    .back-btn:hover:not(:disabled) { background: var(--fill); filter: none; }
    .back-btn:focus-visible { outline: 2px solid var(--brand-600); outline-offset: 2px; }
    .back-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: color-mix(in srgb, var(--tone) 14%, transparent); color: var(--tone); transition: background .3s var(--ease, ease), transform .35s var(--ease-spring, ease); }
    .back-btn:hover .back-icon { background: color-mix(in srgb, var(--tone) 22%, transparent); }
    .back-btn:active .back-icon { transform: scale(.88); }
    .back-icon app-icon { width: 16px; height: 16px; }
    @media (prefers-reduced-motion: reduce) { .back-icon { transition: none; } }
  `,
  ],
})
export class BackButton {
  protected nav = inject(NavHistory);
  /** وجهة احتياطية صريحة (تتقدّم على data.back للمسار) */
  fallback = input<string | null>(null);
  protected target = computed(() => this.fallback() ?? this.nav.fallback());
}
