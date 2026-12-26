import {
  Component,
  Input,
  booleanAttribute,
  computed,
  forwardRef,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  NG_VALIDATORS,
  NG_VALUE_ACCESSOR,
  ValidationErrors,
  Validator,
} from '@angular/forms';
import { APP_MIN_DATE, APP_MIN_DATE_LABEL, isBeforeAppMinDate } from '@core/constants/dates';

export type DateInputType = 'date' | 'datetime-local';

/** أقل قيمة لحقل من هذا النوع: 2024-12-08 أو 2024-12-08T00:00 */
export function dateFloor(type: DateInputType): string {
  return type === 'datetime-local' ? `${APP_MIN_DATE}T00:00` : APP_MIN_DATE;
}

let seq = 0;

/**
 * حقل تاريخ موحّد — بديل <input type="date"> في كل التطبيق، ويقفل ما قبل APP_MIN_DATE (2024/12/08):
 * - نافذة الاختيار لا تسمح بيوم أقدم ([min] الخاص بالحقل يبقى إن كان أحدث).
 * - مع النماذج (formControlName / [formControl] / ngModel): التاريخ الأقدم المكتوب باليد يجعل الحقل غير صالح
 *   (خطأ appMinDate) وتظهر رسالة تحته بعد مغادرته.
 * - بلا نموذج ([value] + (change) + مرجع القالب #ref.value كالحقل الأصلي): التاريخ الأقدم لا يُطلق (change)،
 *   ويعود الحقل إلى آخر قيمة مقبولة عند مغادرته.
 *
 * @example
 * <app-date-input formControlName="requestDate" />
 * <app-date-input type="datetime-local" formControlName="startedAt" />
 * <app-date-input #f [value]="from()" [max]="to()" (change)="from.set(f.value); load()" aria-label="من تاريخ" />
 */
@Component({
  selector: 'app-date-input',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DateInput), multi: true },
    { provide: NG_VALIDATORS, useExisting: forwardRef(() => DateInput), multi: true },
  ],
  host: {
    // هذه تنتقل إلى الحقل الداخلي — لا نُبقيها مكرّرة على العنصر المضيف
    '[attr.id]': 'null',
    '[attr.type]': 'null',
    '[attr.title]': 'null',
    '[attr.aria-label]': 'null',
  },
  template: `
    <input [type]="type()" [attr.id]="id() || null" [value]="current()" [min]="minAttr()" [attr.max]="max() || null"
           [disabled]="isDisabled()" [required]="required()" [class.is-invalid]="showError()"
           [attr.aria-label]="ariaLabel() || null" [attr.title]="title() || null"
           [attr.aria-invalid]="showError() || null" [attr.aria-describedby]="showError() ? errorId : null"
           (input)="onInput($event)" (change)="onNativeChange($event)" (focus)="focused.set(true)" (blur)="onBlur($event)">
    @if (showError()) {
      <small class="form-error" [id]="errorId">أقل تاريخ مسموح هو {{ minLabel }}</small>
    }`,
  styles: [
    `
    :host { display: block; width: 100%; min-width: 0; }
    input.is-invalid { border-color: var(--danger-600); }
    .form-error { display: block; margin-top: 6px; }
  `,
  ],
})
export class DateInput implements ControlValueAccessor, Validator {
  readonly type = input<DateInputType>('date');
  /** يُنقل إلى الحقل الداخلي ليعمل <label for="…"> */
  readonly id = input<string | null | undefined>(null);
  /** حد أدنى خاص بالحقل (مثل اليوم أو «من») — يُطبَّق إن كان أحدث من أقل تاريخ في التطبيق */
  readonly min = input<string | null | undefined>(null);
  readonly max = input<string | null | undefined>(null);
  // eslint-disable-next-line @angular-eslint/no-input-rename -- [disabled] كما في <input>؛ الاسم الداخلي يميّزه عن حالة النموذج
  readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly ariaLabel = input<string | null | undefined>(null, { alias: 'aria-label' });
  readonly title = input<string | null | undefined>(null);

  /** مثل حدث change في <input>: يُطلق بالقيمة الجديدة بعد تحديثها — ولا يُطلق لتاريخ أقدم من المسموح */
  // eslint-disable-next-line @angular-eslint/no-output-native -- عمداً: بديل مباشر لـ (change) في <input type="date">
  readonly change = output<string>();

  /** القيمة الحالية — تُكتب بـ [value] وتُقرأ عبر مرجع القالب (#ref.value) كما في <input> */
  @Input()
  get value(): string {
    return this.current();
  }
  set value(v: unknown) {
    this.writeValue(v);
  }

  protected readonly errorId = `app-date-input-error-${++seq}`;
  protected readonly minLabel = APP_MIN_DATE_LABEL;
  protected readonly current = signal('');
  protected readonly focused = signal(false);
  private readonly formDisabled = signal(false);
  /** آخر قيمة مقبولة (مكتوبة من الخارج أو أُطلقت) — يعود إليها الحقل بلا نموذج إن كُتب تاريخ أقدم */
  private accepted = '';
  /** مربوط بنموذج؟ (حينها يبقى التاريخ الأقدم ظاهراً والتحقق يمنع الحفظ) */
  private formBound = false;

  protected readonly isDisabled = computed(() => this.disabledInput() || this.formDisabled());
  protected readonly minAttr = computed(() => {
    const floor = dateFloor(this.type()),
      min = this.min();
    return min && min > floor ? min : floor;
  });
  /** الرسالة لا تظهر أثناء الكتابة (السنة تمرّ بـ 0002…0202 قبل 2025) */
  protected readonly showError = computed(
    () => !this.focused() && isBeforeAppMinDate(this.current()),
  );

  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  protected onInput(event: Event) {
    const v = (event.target as HTMLInputElement).value;
    this.current.set(v);
    this.onChange(v);
  }

  protected onNativeChange(event: Event) {
    // حدث change الأصلي يصعد إلى العنصر المضيف فيُستدعى (change) مرتين — نكتفي بالـ output
    event.stopPropagation();
    const v = (event.target as HTMLInputElement).value;
    this.current.set(v);
    if (isBeforeAppMinDate(v)) return;
    this.accepted = v;
    this.change.emit(v);
  }

  protected onBlur(event: FocusEvent) {
    this.focused.set(false);
    const v = this.current();
    if (!this.formBound && v !== this.accepted && isBeforeAppMinDate(v)) {
      this.current.set(this.accepted);
      // مباشرة أيضاً: إن لم يُرسم التاريخ الأقدم بعد فقيمة الربط لم تتغيّر ولن يُحدَّث الحقل
      (event.target as HTMLInputElement).value = this.accepted;
    }
    this.onTouched();
  }

  // ---------- ControlValueAccessor / Validator ----------

  writeValue(v: unknown) {
    const s = v == null ? '' : String(v);
    this.current.set(s);
    this.accepted = s;
  }
  registerOnChange(fn: (v: string) => void) {
    this.formBound = true;
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean) {
    this.formDisabled.set(disabled);
  }
  validate(control: AbstractControl): ValidationErrors | null {
    return isBeforeAppMinDate(control.value)
      ? { appMinDate: { min: APP_MIN_DATE, actual: control.value } }
      : null;
  }
}
