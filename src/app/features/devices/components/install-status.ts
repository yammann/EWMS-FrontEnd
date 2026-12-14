import { Component, input } from '@angular/core';
import { INSTALLATION_STATUSES } from '../data-access/device.models';

/** شارة حالة التركيب */
@Component({
  selector: 'app-install-status',
  template: `<span class="badge {{ tone() }}">{{ label() }}</span>`,
  styles: [
    `
    .badge { display: inline-block; padding: 1px 9px; border-radius: var(--radius-full); font-size: var(--text-sm); font-weight: 700; white-space: nowrap; }
    .ok { background: var(--brand-100); color: var(--brand-800); }
    .warn { background: var(--warning-100); color: var(--warning-700); }
    .off { background: var(--fill-strong); color: var(--ink-500); }
  `,
  ],
})
export class InstallStatus {
  status = input.required<number>();
  private item = () => INSTALLATION_STATUSES.find((s) => s.value === this.status());
  label = () => this.item()?.label ?? '—';
  tone = () => this.item()?.tone ?? 'off';
}
