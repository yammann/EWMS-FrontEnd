import { FormArray, FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { maxDecimals } from '@core/utils/validators';
import {
  Currency,
  SupervisionTenderCriterion,
  TenderPath,
} from '../data-access/supervision.models';
import { MAX_SCORE, score, whole } from './contracting-form';
import { termsForm } from './terms-form';

const MAX_AMOUNT = 999_999_999_999_999;
const MAX_QUANTITY = 999_999_999;

const text = (max: number, ...validators: ValidatorFn[]) =>
  new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(max), ...validators],
  });
const filled = [Validators.required, Validators.pattern(/\S/)];
/** مبلغ اختياري أكبر من صفر */
export const moneyValidators = [Validators.min(0.01), Validators.max(MAX_AMOUNT), maxDecimals(2)];
const money = () => new FormControl<number | null>(null, moneyValidators);

/** معيار تقييم: نصه وعلامته القصوى، وهل يستبعد صفرُه العرض */
export const criterionForm = (
  v: Partial<Pick<SupervisionTenderCriterion, 'title' | 'maxScore' | 'isMandatory'>> = {},
) =>
  new FormGroup({
    title: new FormControl(v.title ?? '', {
      nonNullable: true,
      validators: [...filled, Validators.maxLength(200)],
    }),
    maxScore: new FormControl<number | null>(v.maxScore ?? null, [
      Validators.required,
      Validators.min(0.01),
      Validators.max(MAX_SCORE),
      maxDecimals(2),
    ]),
    isMandatory: new FormControl(v.isMandatory ?? false, { nonNullable: true }),
  });
export type CriterionForm = ReturnType<typeof criterionForm>;

export interface TenderItemRow {
  boqItemId: number;
  /** null = من النسخة المعمول بها، اختير الآن */
  boqVersion: number | null;
  code: string;
  description: string;
  unit: string;
  quantity: number | null;
  /** كمية الجدول: لا يُطرح أكثر منها */
  boqQuantity: number;
}
/** بند مطروح: نصه من الجدول ولا يُعدَّل، وكميته كله أو جزء منه */
export const tenderItemForm = (v: TenderItemRow) =>
  new FormGroup({
    item: new FormControl(v, { nonNullable: true }),
    quantity: new FormControl<number | null>(v.quantity, [
      Validators.required,
      Validators.min(0.001),
      Validators.max(Math.min(v.boqQuantity, MAX_QUANTITY)),
      maxDecimals(3),
    ]),
  });
export type TenderItemForm = ReturnType<typeof tenderItemForm>;

/** طلب التعاقد بحدود الخادم (SupervisionTenderFormValidator)؛ وما يلزم للاعتماد يقوله الخادم بعد الحفظ */
export const tenderForm = () =>
  new FormGroup({
    projectId: new FormControl(0, { nonNullable: true, validators: Validators.min(1) }),
    path: new FormControl<number>(TenderPath.Public, { nonNullable: true }),
    title: text(200, ...filled),
    requestingParty: text(200, ...filled),
    justification: text(2000),
    maxDurationDays: whole(1, 3650),
    currency: new FormControl<number>(Currency.Usd, { nonNullable: true }),
    estimatedValue: money(),
    budgetLine: text(100),
    reservationNumber: text(50),
    reservedAmount: money(),
    initialGuaranteeAmount: new FormControl<number | null>(0, [
      Validators.required,
      Validators.min(0),
      Validators.max(MAX_AMOUNT),
      maxDecimals(2),
    ]),
    offerValidityDays: whole(0, 365),
    paymentTerms: text(1000),
    scope: text(2000),
    inquiryContact: text(200),
    docsPassScore: score(MAX_SCORE),
    technicalPassScore: score(MAX_SCORE),
    technicalWeightPercent: score(100),
    documents: new FormArray<CriterionForm>([]),
    technical: new FormArray<CriterionForm>([]),
    items: new FormArray<TenderItemForm>([]),
    terms: termsForm(),
  });
