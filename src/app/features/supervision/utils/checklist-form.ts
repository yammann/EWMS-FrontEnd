import { FormArray, FormControl, FormGroup } from '@angular/forms';
import {
  SupervisionChecklistAnswer,
  SupervisionChecklistAnswerInput,
} from '../data-access/supervision.models';

const answerForm = (item: SupervisionChecklistAnswer) =>
  new FormGroup({
    itemId: new FormControl(item.itemId, { nonNullable: true }),
    /** null = لم يُفحص */
    isAvailable: new FormControl(item.isAvailable),
    note: new FormControl(item.note ?? '', { nonNullable: true }),
  });
export type ChecklistForm = FormArray<ReturnType<typeof answerForm>>;

export const checklistForm = (items: readonly SupervisionChecklistAnswer[]): ChecklistForm =>
  new FormArray(items.map(answerForm));

/** ما أُجيب عنه وحده: ما لا يُرسل يعود عند الخادم «لم يُفحص» */
export const checklistValue = (rows: ChecklistForm): SupervisionChecklistAnswerInput[] =>
  rows
    .getRawValue()
    .filter((row) => row.isAvailable !== null)
    .map((row) => ({
      itemId: row.itemId,
      isAvailable: row.isAvailable!,
      note: row.note.trim() || null,
    }));
