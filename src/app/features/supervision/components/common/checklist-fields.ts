import { Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { SupervisionChecklistAnswer } from '../../data-access/supervision.models';
import { ChecklistForm } from '../../utils/checklist-form';
import { formChanges } from '../../utils/form-changes';

const ANSWERS: readonly { value: boolean | null; label: string }[] = [
  { value: true, label: 'متوفر' },
  { value: false, label: 'غير متوفر' },
  { value: null, label: 'لم يُفحص' },
];

/** بطاقة تحقق: لكل بند متوفر أو غير متوفر أو لم يُفحص، وملاحظة عليه. الأسطر بترتيب البنود نفسها. */
@Component({
  selector: 'app-checklist-fields',
  imports: [ReactiveFormsModule],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/pill-choices.scss',
  ],
  styles: [
    `
    .row { grid-template-columns: minmax(0, 1fr) auto minmax(0, .8fr); align-items: center; }
    .text { overflow-wrap: anywhere; }
    @media (max-width: 760px) { .row { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
  template: `
    <div class="rows">
      @for (item of items(); track item.itemId; let i = $index) {
        @let row = rows().controls[i];
        <div class="row" [formGroup]="row">
          <span class="text" [id]="'check-' + item.itemId">{{ item.text }}</span>
          <div class="choices" role="radiogroup" [attr.aria-labelledby]="'check-' + item.itemId">
            @for (a of answers; track a.label) {
              <label class="choice" [class.on]="changes() && row.controls.isAvailable.value === a.value" [class.reject]="a.value === false"><input type="radio" [attr.name]="'check-' + item.itemId" formControlName="isAvailable" [value]="a.value"> {{ a.label }}</label>
            }
          </div>
          <input autocomplete="off" formControlName="note" maxlength="300" placeholder="ملاحظة" [attr.aria-label]="'ملاحظة على ' + item.text">
        </div>
      }
    </div>`,
})
export class ChecklistFields {
  items = input.required<readonly SupervisionChecklistAnswer[]>();
  rows = input.required<ChecklistForm>();
  readonly answers = ANSWERS;
  changes = formChanges(this.rows);
}
