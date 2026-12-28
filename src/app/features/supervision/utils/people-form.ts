import { FormArray, FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import {
  CommitteeRole,
  SupervisionCommitteeMember,
  SupervisionCommitteeMemberInput,
  SupervisionPerson,
  SupervisionPersonInput,
} from '../data-access/supervision.models';

/** حدود الخادم (SupervisionDocumentRules): من على الوثيقة، وأعضاء اللجنة */
export const MAX_PEOPLE = 20;
export const MAX_MEMBERS = 30;

/** موظف من القائمة أو اسم مكتوب */
const named: ValidatorFn = (row) =>
  row.value.userId || row.value.name?.trim() ? null : { named: true };

/** سطر اسم: موظف من فرع الإشراف (userId)، أو اسم كما كُتب على الورقة (userId = 0) */
export const personForm = (p?: Partial<SupervisionPerson & { role: number }>) =>
  new FormGroup(
    {
      userId: new FormControl(p?.userId ?? 0, { nonNullable: true }),
      name: new FormControl(p?.userId ? '' : (p?.name ?? ''), {
        nonNullable: true,
        validators: Validators.maxLength(150),
      }),
      title: new FormControl(p?.title ?? '', {
        nonNullable: true,
        validators: Validators.maxLength(150),
      }),
      role: new FormControl<number>(p?.role ?? CommitteeRole.Member, { nonNullable: true }),
    },
    named,
  );
export type PersonForm = ReturnType<typeof personForm>;

/** أعضاء محفوظون بصفتهم الوظيفية */
export const memberForm = (m: SupervisionCommitteeMember) =>
  personForm({ userId: m.userId, name: m.name, title: m.jobTitle, role: m.role });

const identity = (row: PersonForm) => {
  const { userId, name } = row.getRawValue();
  return userId ? { userId } : { name: name.trim() };
};
const title = (row: PersonForm) => row.getRawValue().title.trim() || null;

export const peopleValue = (rows: FormArray<PersonForm>): SupervisionPersonInput[] =>
  rows.controls.map((row) => ({ ...identity(row), title: title(row) }));

export const membersValue = (rows: FormArray<PersonForm>): SupervisionCommitteeMemberInput[] =>
  rows.controls.map((row) => ({
    ...identity(row),
    role: row.getRawValue().role,
    jobTitle: title(row),
  }));

/** للجنة رئيس واحد */
export const oneChairman: ValidatorFn = (rows) => {
  const chairmen = (rows as FormArray<PersonForm>).controls.filter(
    (row) => row.value.role === CommitteeRole.Chairman,
  ).length;
  return chairmen === 1 ? null : { chairman: true };
};
