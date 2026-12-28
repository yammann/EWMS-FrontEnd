import { Component, computed, input } from '@angular/core';
import { StatusChip } from '@shared/ui/status-chip';
import { SUPERVISION_TONES, SupervisionStatusKind } from '../../utils/supervision-tones';

/** شارة حالة سجل إشراف: اللون من نوعه، والاسم العربي من الخادم */
@Component({
  selector: 'app-supervision-chip',
  imports: [StatusChip],
  template: `<app-status-chip [tone]="tone()" [name]="name()" />`,
  styles: [`:host { display: inline-flex; }`],
})
export class SupervisionChip {
  kind = input.required<SupervisionStatusKind>();
  status = input.required<number>();
  name = input.required<string>();
  tone = computed(() => SUPERVISION_TONES[this.kind()][this.status()] ?? 'draft');
}
