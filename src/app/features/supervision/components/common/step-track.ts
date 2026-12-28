import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { Icon } from '@shared/ui/icon';

export interface TrackStep {
  label: string;
  date?: string | null;
  state: 'done' | 'current' | 'next' | 'stopped';
}

/** خطوات متتابعة بحالتها وتاريخها: سير العقد، ودورة الوثيقة. أفقية، وعمودية في الشاشات الضيقة. */
@Component({
  selector: 'app-step-track',
  imports: [DatePipe, Icon],
  template: `
    <ol [attr.aria-label]="label()">
      @for (s of steps(); track s.label) {
        <li [class]="s.state" [attr.aria-current]="s.state === 'current' ? 'step' : null">
          <span class="dot">@if (s.state === 'done') { <app-icon name="checkmark" [size]="13" /> } @else if (s.state === 'stopped') { <app-icon name="xmark" [size]="13" /> }</span>
          <span class="label">{{ s.label }}</span>
          <span class="date">{{ s.date ? (s.date | date:'yyyy/MM/dd') : '' }}</span>
        </li>
      }
    </ol>`,
  styleUrl: './step-track.scss',
})
export class StepTrack {
  steps = input.required<readonly TrackStep[]>();
  label = input.required<string>();
}
