import { Component, input } from '@angular/core';

/** شارة حالة الطلب بلونها المعرَّف في جدول الحالات (يعمل في الوضعين الفاتح والداكن) */
@Component({
  selector: 'app-status-chip',
  template: `<span class="chip" [style.--c]="color() || 'var(--ink-400)'"><i aria-hidden="true"></i>{{ name() }}</span>`,
  styles: [
    `
    .chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: var(--radius-full); font-size: var(--text-sm); font-weight: 700; white-space: nowrap;
      background: color-mix(in srgb, var(--c) 16%, transparent); color: color-mix(in srgb, var(--c) 62%, var(--ink-900)); }
    i { width: 7px; height: 7px; border-radius: 50%; background: var(--c); }
  `,
  ],
})
export class StatusChip {
  name = input.required<string>();
  color = input<string | null | undefined>('');
}
