import { Component, computed, input } from '@angular/core';
import { FormArray, FormControl, ReactiveFormsModule } from '@angular/forms';
import { Icon } from '@shared/ui/icon';
import { SupervisionTenderCriterion } from '../../data-access/supervision.models';
import { MAX_SCORE } from '../../utils/contracting-form';
import { formChanges } from '../../utils/form-changes';
import { CriterionForm, criterionForm } from '../../utils/tender-form';

/** معايير مرحلة واحدة (الوثائق أو الفني) بعلاماتها القصوى، وحد النجاح فيها. ترتيبها ترتيب إدخال العلامات. */
@Component({
  selector: 'app-criteria-fields',
  imports: [ReactiveFormsModule, Icon],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 14px; }
    .criterion { grid-template-columns: minmax(0, 4fr) minmax(0, 1fr) auto auto; }
    .criterion .check { align-self: end; min-height: 42px; align-items: center; }
    .criterion .check input { margin-top: 0; }
    .pass { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 14px; }
    @media (max-width: 700px) {
      .criterion { grid-template-columns: minmax(0, 1fr) auto; }
      .criterion .wide { grid-column: 1 / -1; }
    }
  `,
  ],
  template: `
    <div class="rows">
      @for (r of rows(); track r; let i = $index) {
        <fieldset class="row criterion" [formGroup]="r">
          <label class="form-field wide"><span class="form-label">المعيار {{ i + 1 }}</span>
            <input autocomplete="off" formControlName="title" maxlength="200">
            @if (r.controls.title.touched && r.controls.title.invalid) { <small class="form-error">اكتب نص المعيار</small> }</label>
          <label class="form-field"><span class="form-label">العلامة القصوى</span>
            <input autocomplete="off" type="number" min="0" step="any" formControlName="maxScore">
            @if (r.controls.maxScore.touched && r.controls.maxScore.invalid) { <small class="form-error">أكبر من 0 وحتى {{ max }}</small> }</label>
          <label class="check" title="عرض علامته صفر في هذا المعيار يُستبعد مهما بلغ مجموعه"><input type="checkbox" formControlName="isMandatory"> شرط لازم</label>
          <button type="button" class="icon-btn danger row-remove" [attr.aria-label]="'حذف المعيار ' + (i + 1)" title="حذف المعيار" (click)="remove(i)"><app-icon name="trash" [size]="16" /></button>
        </fieldset>
      } @empty { <p class="rows-empty">لا معايير. لا يُعتمد الطلب بلا معايير لهذه المرحلة.</p> }
    </div>
    <div class="rows-foot">
      <div class="actions">
        <button type="button" class="btn btn-ghost" (click)="add()">+ معيار</button>
        @for (o of missing(); track o.title) { <button type="button" class="btn btn-ghost" (click)="add(o)">+ {{ o.title }}</button> }
      </div>
      <p class="total">مجموع العلامات <strong>{{ total() }}</strong></p>
    </div>
    <div class="pass">
      <label class="form-field"><span class="form-label">حد النجاح</span>
        <input autocomplete="off" type="number" min="0" step="any" [formControl]="pass()">
        @if (pass().touched && pass().invalid) { <small class="form-error">علامة بين 0 و{{ max }}، بمنزلتين على الأكثر</small> }
        @else if (total() > max) { <small class="form-error">مجموع علامات المرحلة {{ max }} على الأكثر</small> }
        @else if (rows().length && total() < (pass().value ?? 0)) { <small class="hint soon">مجموع العلامات أقل من حد النجاح، فلا يُعتمد الطلب.</small> }
        @else { <small class="hint">عرض مجموعه أقل منه يُستبعد.</small> }</label>
      <ng-content />
    </div>`,
})
export class CriteriaFields {
  array = input.required<FormArray<CriterionForm>>();
  pass = input.required<FormControl<number | null>>();
  /** معايير جاهزة تُضاف عند الحاجة */
  optional = input<readonly SupervisionTenderCriterion[]>([]);
  readonly max = MAX_SCORE;

  private changes = formChanges(this.array);
  rows = computed(() => {
    this.changes();
    return [...this.array().controls];
  });
  total = computed(() =>
    this.rows().reduce((sum, r) => Math.round((sum + (r.value.maxScore ?? 0)) * 100) / 100, 0),
  );
  missing = computed(() => {
    const titles = this.rows().map((r) => r.value.title?.trim());
    return this.optional().filter((o) => !titles.includes(o.title));
  });

  add(criterion?: SupervisionTenderCriterion) {
    this.array().push(criterionForm(criterion));
    this.array().markAsDirty();
  }

  remove(index: number) {
    this.array().removeAt(index);
    this.array().markAsDirty();
  }
}
