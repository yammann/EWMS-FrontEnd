import { Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { TermsForm } from '../../utils/terms-form';

interface TermField {
  key: keyof TermsForm['controls'];
  label: string;
  unit: string;
  hint?: string;
  /** نص الخطأ يذكر الحد المقبول */
  range: string;
}

const PENALTY: TermField[] = [
  {
    key: 'dailyPenaltyPercent',
    label: 'غرامة اليوم الواحد',
    unit: '%',
    hint: 'من قيمة العقد عن كل يوم تأخير.',
    range: 'نسبة بين 0 و100، بأربع منازل على الأكثر',
  },
  {
    key: 'penaltyDoublesEveryDays',
    label: 'تتضاعف الغرامة كل',
    unit: 'يوم',
    hint: 'اتركه فارغاً إن كانت لا تتضاعف.',
    range: 'عدد أيام صحيح أكبر من صفر، أو فارغ',
  },
  {
    key: 'penaltyCapPercent',
    label: 'سقف الغرامة',
    unit: '%',
    hint: 'لا يتجاوزه مجموع الغرامة من قيمة العقد.',
    range: 'نسبة بين 0 و100، بمنزلتين على الأكثر',
  },
  {
    key: 'maxDelayDays',
    label: 'أقصى مدة تأخير',
    unit: 'يوم',
    hint: 'اتركه فارغاً إن كانت بلا حد.',
    range: 'عدد أيام صحيح أكبر من صفر، أو فارغ',
  },
];
const SECURITY: TermField[] = [
  {
    key: 'finalGuaranteePercent',
    label: 'التأمين النهائي',
    unit: '%',
    hint: 'من قيمة العقد.',
    range: 'نسبة بين 0 و100، بمنزلتين على الأكثر',
  },
  {
    key: 'retentionPercent',
    label: 'المحتجز من الكشوف',
    unit: '%',
    range: 'نسبة بين 0 و100، بمنزلتين على الأكثر',
  },
  {
    key: 'changeLimitPercent',
    label: 'حد أوامر التغيير',
    unit: '%',
    hint: 'من قيمة العقد.',
    range: 'نسبة بين 0 و100، بمنزلتين على الأكثر',
  },
  { key: 'warrantyMonths', label: 'مدة الضمان', unit: 'شهر', range: 'عدد أشهر صحيح بين 0 و240' },
];

/** حقول الشروط المالية والمدد: غرامة التأخير ثم الضمانات. النموذج نفسه في إعدادات الفرع وفي العقد. */
@Component({
  selector: 'app-supervision-terms-fields',
  imports: [ReactiveFormsModule],
  styleUrls: [
    '../../../../shared/styles/form-sections.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 18px; }
    .form-grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 14px; }
    .with-unit { display: flex; align-items: center; gap: 8px; }
    .with-unit input { min-width: 0; }
    .unit { flex: none; min-width: 2.2em; color: var(--ink-500); font-size: var(--text-base); }
  `,
  ],
  template: `
    @for (section of sections; track section.title) {
      <section class="form-section" [formGroup]="group()">
        <h3>{{ section.title }}</h3>
        <div class="form-grid-4">
          @for (f of section.fields; track f.key) {
            @let control = group().controls[f.key];
            <label class="form-field"><span class="form-label">{{ f.label }}</span>
              <span class="with-unit"><input autocomplete="off" type="number" min="0" step="any" [formControlName]="f.key"><span class="unit">{{ f.unit }}</span></span>
              @if (control.touched && control.invalid) { <small class="form-error">{{ f.range }}</small> }
              @else if (f.hint) { <small class="hint">{{ f.hint }}</small> }
            </label>
          }
        </div>
      </section>
    }`,
})
export class SupervisionTermsFields {
  group = input.required<TermsForm>();
  sections = [
    { title: 'غرامة التأخير', fields: PENALTY },
    { title: 'التأمين والمحتجز والضمان', fields: SECURITY },
  ];
}
