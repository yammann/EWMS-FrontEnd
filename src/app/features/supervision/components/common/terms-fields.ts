import { Component, input } from '@angular/core';
import { TermsForm } from '../../utils/terms-form';
import { NumberField, NumberFields } from './number-fields';

type TermField = NumberField<keyof TermsForm['controls']>;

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
  imports: [NumberFields],
  styleUrls: ['../../../../shared/styles/form-sections.scss'],
  styles: [`:host { display: grid; gap: 18px; }`],
  template: `
    @for (section of sections; track section.title) {
      <section class="form-section">
        <h3>{{ section.title }}</h3>
        <app-number-fields [group]="group()" [fields]="section.fields" />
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
