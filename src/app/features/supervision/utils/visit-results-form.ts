import { FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import {
  CheckResult,
  FindingPriority,
  FollowUpResult,
  SupervisionFinding,
  SupervisionFindingFollowUp,
  SupervisionVisitCheck,
  SupervisionVisitCheckInput,
  SupervisionVisitFindingInput,
  SupervisionVisitFollowUpInput,
} from '../data-access/supervision.models';

/** حدود الخادم (SupervisionVisitRules) */
export const MAX_FINDINGS = 100;
export const MAX_CHECKS = 200;

const text = (value: string | null | undefined, max: number, required = false) =>
  new FormControl(value ?? '', {
    nonNullable: true,
    validators: [
      Validators.maxLength(max),
      ...(required ? [Validators.required, Validators.pattern(/\S/)] : []),
    ],
  });
const clean = (value: string) => value.trim() || null;

/** ملاحظة تفتحها الزيارة. `day` يوم الزيارة: موعد المعالجة لا يكون قبله */
export const findingForm = (day: ValidatorFn, f?: Partial<SupervisionFinding>) =>
  new FormGroup({
    id: new FormControl<number | null>(f?.id ?? null),
    refNumber: new FormControl<number | null>(f?.refNumber ?? null),
    contractItemId: new FormControl<number | null>(f?.contractItemId ?? null),
    description: text(f?.description, 1000, true),
    location: text(f?.location, 300),
    priority: new FormControl<number>(f?.priority ?? FindingPriority.Normal, { nonNullable: true }),
    correctiveAction: text(f?.correctiveAction, 1000),
    responsibleParty: text(f?.responsibleParty, 200),
    dueDate: new FormControl(f?.firstDueDate?.slice(0, 10) ?? '', {
      nonNullable: true,
      validators: day,
    }),
  });
export type FindingForm = ReturnType<typeof findingForm>;

export const findingValue = (row: FindingForm): SupervisionVisitFindingInput => {
  const v = row.getRawValue();
  return {
    id: v.id,
    contractItemId: v.contractItemId,
    description: v.description.trim(),
    location: clean(v.location),
    priority: v.priority,
    correctiveAction: clean(v.correctiveAction),
    responsibleParty: clean(v.responsibleParty),
    dueDate: v.dueDate || null,
  };
};

/** الملاحظة التي تعالج الفحص: سطر من هذا النموذج (ولو أُعيد ترتيبه)، أو رقم ملاحظة سابقة على العقد */
export type CheckLink = FindingForm | number | null;

export const checkForm = (c?: SupervisionVisitCheck, link: CheckLink = null) =>
  new FormGroup({
    contractItemId: new FormControl<number | null>(c?.contractItemId ?? null),
    subject: text(c?.subject, 500, true),
    reference: text(c?.reference, 300),
    result: new FormControl<number>(c?.result ?? CheckResult.Conforming, { nonNullable: true }),
    link: new FormControl<CheckLink>(link),
  });
export type CheckForm = ReturnType<typeof checkForm>;

export const checkValue = (
  row: CheckForm,
  findings: readonly FindingForm[],
): SupervisionVisitCheckInput => {
  const v = row.controls;
  const link = v.link.value;
  const index = link instanceof FormGroup ? findings.indexOf(link) : -1;
  return {
    contractItemId: v.contractItemId.value,
    subject: v.subject.value.trim(),
    reference: clean(v.reference.value),
    result: v.result.value,
    findingIndex: index >= 0 ? index : null,
    findingId: typeof link === 'number' ? link : null,
  };
};

/** ما يُعرض من ملاحظة سابقة بجانب متابعتها */
export interface FollowedFinding {
  id: number;
  refNumber: number;
  description: string;
  location: string | null;
  dueDate: string | null;
  isOverdue: boolean;
}

/** لا تُغلق الملاحظة إلا بدليل، والموعد الجديد (لما بقي مفتوحاً) لا يكون قبل يوم الزيارة */
const followUpRules =
  (day: ValidatorFn): ValidatorFn =>
  (row) => {
    const { result, evidence } = row.value;
    if (result === FollowUpResult.Closed) return evidence?.trim() ? null : { evidence: true };
    return result === FollowUpResult.Continues ? day(row.get('dueDate')!) : null;
  };

/** متابعة ملاحظة سابقة؛ النتيجة 0 = لم تُتابَع في هذه الزيارة فلا تُرسل */
export const followUpForm = (
  day: ValidatorFn,
  finding: FollowedFinding,
  saved?: SupervisionFindingFollowUp,
) =>
  new FormGroup(
    {
      finding: new FormControl(finding, { nonNullable: true }),
      result: new FormControl<number>(saved?.result ?? 0, { nonNullable: true }),
      treatment: text(saved?.treatment, 1000),
      evidence: text(saved?.evidence, 500),
      dueDate: new FormControl(saved?.dueDate?.slice(0, 10) ?? '', { nonNullable: true }),
    },
    followUpRules(day),
  );
export type FollowUpForm = ReturnType<typeof followUpForm>;

export const followUpValue = (row: FollowUpForm): SupervisionVisitFollowUpInput => {
  const v = row.getRawValue();
  return {
    findingId: v.finding.id,
    result: v.result,
    treatment: clean(v.treatment),
    // حقل أخفاه تغيير النتيجة لا يُرسل
    evidence: v.result === FollowUpResult.Closed ? clean(v.evidence) : null,
    dueDate: v.result === FollowUpResult.Continues ? v.dueDate || null : null,
  };
};
