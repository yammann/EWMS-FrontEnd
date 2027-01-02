import { DatePipe } from '@angular/common';
import { Component, ElementRef, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { liveReload } from '@core/services/live-reload';
import { integer } from '@core/utils/validators';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { PageForm } from '@shared/ui/page-form';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { SupervisionSettingsService } from '../../data-access/supervision-settings.service';
import { SupervisionSettings } from '../../data-access/supervision.models';
import { ContractingForm, contractingForm, contractingValue } from '../../utils/contracting-form';
import { orgBranches } from '../../utils/org-branches';
import { formReady } from '../../utils/reveal-invalid';
import { termsForm, termsValue } from '../../utils/terms-form';
import { NumberField, NumberFields } from '../common/number-fields';
import { SupervisionTermsFields } from '../common/terms-fields';

const days = (min: number, max: number, ...more: ValidatorFn[]) =>
  new FormControl<number | null>(null, [
    Validators.required,
    Validators.min(min),
    Validators.max(max),
    integer,
    ...more,
  ]);

const CONTRACTING: NumberField<keyof ContractingForm['controls']>[] = [
  {
    key: 'minAnnouncementDays',
    label: 'أقل مدة للإعلان',
    unit: 'يوم',
    hint: 'مدة أقصر منها تحتاج سبباً مكتوباً.',
    range: 'عدد أيام صحيح بين 0 و365',
  },
  {
    key: 'offerValidityDays',
    label: 'التزام العارض بعرضه',
    unit: 'يوم',
    hint: 'بعد آخر يوم لتقديم العروض.',
    range: 'عدد أيام صحيح بين 0 و365',
  },
  {
    key: 'docsPassScore',
    label: 'حد نجاح الوثائق',
    unit: 'علامة',
    hint: 'من مجموع علامات معاييرها.',
    range: 'علامة بين 0 و500، بمنزلتين على الأكثر',
  },
  {
    key: 'technicalPassScore',
    label: 'حد نجاح العرض الفني',
    unit: 'علامة',
    hint: 'للعمليات متعددة المراحل.',
    range: 'علامة بين 0 و500، بمنزلتين على الأكثر',
  },
  {
    key: 'technicalWeightPercent',
    label: 'وزن العلامة الفنية',
    unit: '%',
    hint: 'للعمليات متعددة المراحل، والباقي للسعر.',
    range: 'نسبة بين 0 و100، بمنزلتين على الأكثر',
  },
  {
    key: 'objectionDays',
    label: 'مهلة الاعتراض',
    unit: 'يوم',
    hint: 'بين النتائج الفنية وفتح المالي. 0 = بلا مهلة.',
    range: 'عدد أيام صحيح بين 0 و90',
  },
  {
    key: 'committeeValidityMonths',
    label: 'مدة عمل لجنة الفض',
    unit: 'شهر',
    hint: 'من تاريخ قرار تشكيلها.',
    range: 'عدد أشهر صحيح بين 1 و60',
  },
];

/** التنبيه الثاني أقرب إلى الانتهاء من الأول */
const secondBeforeFirst: ValidatorFn = (group) => {
  const first = group.get('guaranteeFirstAlertDays')?.value;
  const second = group.get('guaranteeSecondAlertDays')?.value;
  return first != null && second != null && second >= first ? { alertOrder: true } : null;
};

/** الشروط والمهل لفرع واحد: تُنسخ إلى كل عقد جديد، ولا تمسّ العقود القائمة */
@Component({
  selector: 'app-supervision-terms-panel',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    ActionButton,
    Alert,
    EmptyState,
    Icon,
    NumberFields,
    PageForm,
    SearchSelect,
    SelectOption,
    SupervisionTermsFields,
  ],
  templateUrl: './terms-panel.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 16px; }
    form { display: grid; gap: 18px; }
    .form-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .branch-pick { max-width: 340px; }
  `,
  ],
})
export class SupervisionTermsPanel {
  private service = inject(SupervisionSettingsService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private latest = latestRequest();

  branches = orgBranches();
  readonly contractingFields = CONTRACTING;
  /** 0 = فرعي؛ من يتصفح المؤسسة يختار */
  branchId = signal(0);

  settings = signal<SupervisionSettings | null>(null);
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  saveError = signal('');

  form = new FormGroup(
    {
      terms: termsForm(),
      staleProjectDays: days(1, 365),
      visitEntryDays: days(1, 60),
      contractorStartDays: days(1, 90),
      guaranteeFirstAlertDays: days(1, 365),
      guaranteeSecondAlertDays: days(0, 364),
      contracting: contractingForm(),
    },
    secondBeforeFirst,
  );

  constructor() {
    // لا يُستبدل نموذج يملؤه المستخدم بما حفظه غيره: الخادم يرفض الحفظ القديم برسالته
    liveReload('supervision', () => {
      if (!this.form.dirty) this.load();
    });
    this.load();
  }

  setBranch(id: number) {
    if (id === this.branchId()) return;
    this.branchId.set(id);
    this.settings.set(null);
    this.load();
  }

  load() {
    this.latest(this.service.get(this.branchId() || null), this.loading, this.error, (s) =>
      this.show(s),
    );
  }

  private show(s: SupervisionSettings) {
    this.settings.set(s);
    this.saveError.set('');
    this.form.reset(s);
    if (s.canEdit) this.form.enable();
    else this.form.disable();
  }

  save() {
    const current = this.settings();
    if (!current || this.saving() || !formReady(this.form, this.host)) return;
    const v = this.form.getRawValue();
    const body = {
      branchId: this.branchId() || null,
      terms: termsValue(this.form.controls.terms),
      staleProjectDays: v.staleProjectDays!,
      visitEntryDays: v.visitEntryDays!,
      contractorStartDays: v.contractorStartDays!,
      guaranteeFirstAlertDays: v.guaranteeFirstAlertDays!,
      guaranteeSecondAlertDays: v.guaranteeSecondAlertDays!,
      contracting: contractingValue(this.form.controls.contracting),
      rowVersion: current.rowVersion,
    };
    trackRequest(this.service.update(body), this.saving, this.saveError, (saved) => {
      this.toast.success('حُفظت الشروط والمهل', 'save');
      this.show(saved);
    });
  }
}
