import { FormControl, FormGroup, Validators } from '@angular/forms';
import { integer, maxDecimals } from '@core/utils/validators';
import { SupervisionContractingSettings } from '../data-access/supervision.models';

export const whole = (min: number, max: number) =>
  new FormControl<number | null>(null, [
    Validators.required,
    Validators.min(min),
    Validators.max(max),
    integer,
  ]);
export const score = (max: number) =>
  new FormControl<number | null>(null, [
    Validators.required,
    Validators.min(0),
    Validators.max(max),
    maxDecimals(2),
  ]);

/** أكبر علامة أو حد نجاح يقبله الخادم */
export const MAX_SCORE = 500;

/** ما تبدأ به كل عملية تعاقد جديدة، ومهلة خطواتها، بحدود الخادم (SupervisionContractingSettingsValidator) */
export const contractingForm = () =>
  new FormGroup({
    minAnnouncementDays: whole(0, 365),
    offerValidityDays: whole(0, 365),
    docsPassScore: score(MAX_SCORE),
    technicalPassScore: score(MAX_SCORE),
    technicalWeightPercent: score(100),
    objectionDays: whole(0, 90),
    committeeValidityMonths: whole(1, 60),
    stepTargetDays: whole(1, 90),
  });
export type ContractingForm = ReturnType<typeof contractingForm>;

export const contractingValue = (form: ContractingForm) =>
  form.getRawValue() as SupervisionContractingSettings;
