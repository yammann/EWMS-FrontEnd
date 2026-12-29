import { Component, input } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { formChanges } from '../../utils/form-changes';

/** حقل رقم بوحدته: نسبة، أيام، أشهر، علامة… */
export interface NumberField<K extends string = string> {
  key: K;
  label: string;
  unit: string;
  hint?: string;
  /** نص الخطأ يذكر الحد المقبول */
  range: string;
}

/** حقول أرقام متجاورة، لكل منها وحدته وشرحه وحدّه المقبول. القواعد في النموذج نفسه. */
@Component({
  selector: 'app-number-fields',
  imports: [ReactiveFormsModule],
  styleUrls: [
    '../../../../shared/styles/form-sections.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
  styles: [
    `
    .number-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 14px; }
    .with-unit { display: flex; align-items: center; gap: 8px; }
    .with-unit input { min-width: 0; }
    .unit { flex: none; min-width: 2.2em; color: var(--ink-500); font-size: var(--text-base); }
  `,
  ],
  template: `
    <div class="number-grid" [formGroup]="group()">
      @for (f of fields(); track f.key) {
        @let control = group().controls[f.key];
        <label class="form-field"><span class="form-label">{{ f.label }}</span>
          <span class="with-unit"><input autocomplete="off" type="number" min="0" step="any" [formControlName]="f.key"><span class="unit">{{ f.unit }}</span></span>
          @if (changes() && control.touched && control.invalid) { <small class="form-error">{{ f.range }}</small> }
          @else if (f.hint) { <small class="hint">{{ f.hint }}</small> }
        </label>
      }
    </div>`,
})
export class NumberFields {
  group = input.required<FormGroup>();
  fields = input.required<readonly NumberField[]>();
  /** محاولة حفظ من الصفحة تُظهر أخطاء الحقول هنا */
  changes = formChanges(this.group);
}
