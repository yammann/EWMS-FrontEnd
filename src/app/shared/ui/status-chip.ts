import { Component, input } from '@angular/core';

/** لون شارة الحالة: draft رمادي، pending ينتظر جهة، noted جارٍ، approved منجز، rejected مرفوض أو عاجل، cancelled ملغى */
export type StatusTone = 'draft' | 'pending' | 'approved' | 'noted' | 'rejected' | 'cancelled';

/** شارة حالة بلون ونقطة ونص — لا تعتمد على اللون وحده. كل ميزة تحوّل قيم حالاتها إلى لون. */
@Component({
  selector: 'app-status-chip',
  template: `<span class="status-badge tone-{{ tone() }}"><span class="status-badge-dot" aria-hidden="true"></span>{{ name() }}</span>`,
  styleUrl: './status-chip.scss',
})
export class StatusChip {
  tone = input.required<StatusTone>();
  name = input.required<string>();
}
