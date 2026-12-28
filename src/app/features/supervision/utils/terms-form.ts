import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { integer, maxDecimals } from '@core/utils/validators';
import { SupervisionTerms } from '../data-access/supervision.models';

const number = (validators: ValidatorFn[]) => new FormControl<number | null>(null, validators);
const percentage = () =>
  number([Validators.required, Validators.min(0), Validators.max(100), maxDecimals(2)]);
const optionalDays = () => number([Validators.min(1), Validators.max(3650), integer]);

/** حقول الشروط المالية والمدد بحدود الخادم (SupervisionTermsValidator): في إعدادات الفرع وفي كل عقد */
export const termsForm = () =>
  new FormGroup({
    dailyPenaltyPercent: number([
      Validators.required,
      Validators.min(0),
      Validators.max(100),
      maxDecimals(4),
    ]),
    penaltyDoublesEveryDays: optionalDays(),
    penaltyCapPercent: percentage(),
    maxDelayDays: optionalDays(),
    finalGuaranteePercent: percentage(),
    retentionPercent: percentage(),
    changeLimitPercent: percentage(),
    warrantyMonths: number([Validators.required, Validators.min(0), Validators.max(240), integer]),
  });
export type TermsForm = ReturnType<typeof termsForm>;

/** قيم النموذج كما يرسلها الحفظ (بعد التحقق: الحقول المطلوبة ليست فارغة) */
export const termsValue = (form: TermsForm) => form.getRawValue() as SupervisionTerms;
