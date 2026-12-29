import { Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormGroupDirective, ReactiveFormsModule } from '@angular/forms';
import { merge, switchMap } from 'rxjs';
import { Icon } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import {
  CommitteeRole,
  SupervisionEmployee,
  SupervisionPerson,
} from '../../data-access/supervision.models';
import { PersonForm, personForm } from '../../utils/people-form';

/**
 * أسماء من على الورقة بترتيبهم: موظف من القائمة أو اسم مكتوب، وصفته. وللجنة دور كل عضو (committee).
 * أسماء تُؤرشف مع الوثيقة، وليست توقيعاً إلكترونياً.
 */
@Component({
  selector: 'app-people-fields',
  host: { '[class.incomplete]': 'rows().invalid' },
  imports: [ReactiveFormsModule, Icon, SearchSelect, SelectOption],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  template: `
    <div class="form-section">
      <h3>{{ heading() }}</h3>
      @if (hint()) { <p class="hint">{{ hint() }}</p> }
      <div class="rows">
        @for (row of drawn(); track row; let i = $index) {
          <fieldset class="row" [class.committee]="withRoles()" [formGroup]="row">
            <label class="form-field"><span class="form-label">الاسم</span>
              <app-select formControlName="userId">
                <option [ngValue]="0">اسم من خارج القائمة</option>
                @for (e of options(); track e.id) { <option [ngValue]="e.id">{{ e.name }}</option> }
              </app-select>
              @if (!row.value.userId) {
                <input autocomplete="off" formControlName="name" maxlength="150" placeholder="اكتب الاسم كما على الورقة" [attr.aria-label]="'الاسم ' + (i + 1)">
                @if (row.touched && row.hasError('named')) { <small class="form-error">اختر موظفاً أو اكتب الاسم</small> }
              }</label>
            <label class="form-field"><span class="form-label">{{ committee() ? 'الصفة الوظيفية' : 'الصفة' }}</span>
              <input autocomplete="off" formControlName="title" maxlength="150"></label>
            @if (withRoles()) {
              <label class="form-field"><span class="form-label">الدور</span>
                <app-select formControlName="role">@for (r of roles(); track r.value) { <option [ngValue]="r.value">{{ r.name }}</option> }</app-select></label>
            }
            <button type="button" class="icon-btn danger row-remove" [attr.aria-label]="'حذف الاسم ' + (i + 1)" title="حذف الاسم" (click)="remove(i)"><app-icon name="trash" [size]="16" /></button>
          </fieldset>
        } @empty { <p class="rows-empty">لا أسماء.</p> }
      </div>
      <div class="rows-foot">
        <button type="button" class="btn btn-ghost btn-sm" [disabled]="rows().length >= max()" (click)="add()">+ {{ committee() ? 'عضو' : 'اسم' }}</button>
        @if (rows().touched && rows().hasError('chairman')) { <small class="form-error">حدّد رئيساً واحداً للجنة</small> }
        @else if (rows().touched && rows().hasError('voter')) { <small class="form-error">أضف إلى رئيس اللجنة عضواً يصوّت معه على الأقل</small> }
        @else if (rows().touched && rows().hasError('organizers')) { <small class="form-error">للجنة منظم جلسات واحد</small> }
        @else if (rows().touched && rows().hasError('minlength')) { <small class="form-error">أضف اسماً واحداً على الأقل</small> }
      </div>
    </div>`,
  styles: [
    `
    .row { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) auto; }
    .row.committee { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, .7fr) auto; }
    @media (max-width: 620px) { .row, .row.committee { grid-template-columns: minmax(0, 1fr); } }
  `,
  ],
})
export class PeopleFields {
  private lookups = inject(SupervisionLookupsService);

  rows = input.required<FormArray<PersonForm>>();
  employees = input.required<readonly SupervisionEmployee[]>();
  heading = input('الأسماء على الورقة');
  hint = input('');
  max = input.required<number>();
  committee = input(false, { transform: booleanAttribute });
  /** أدوار تقبلها هذه اللجنة: المنظم للجنتي الفض وحدهما، والمتمم لمحضر الجلسة */
  allowedRoles = input<readonly number[]>([CommitteeRole.Chairman, CommitteeRole.Member]);
  /** الأسماء المحفوظة: موظف ترك الفرع يبقى اسمه في الاختيار */
  saved = input<readonly Pick<SupervisionPerson, 'userId' | 'name'>[]>([]);

  private allRoles = this.lookups.enum('committeeRole');
  /** لجنة بدور واحد (المتممون) لا يُختار فيها الدور */
  withRoles = computed(() => this.committee() && this.allowedRoles().length > 1);
  roles = computed(() => this.allRoles().filter((r) => this.allowedRoles().includes(r.value)));
  /** حالة النموذج ليست إشارات: يُعاد الرسم مع كل تغيير في الأسطر، وعند محاولة الحفظ (تظهر الأخطاء) */
  private submits = inject(FormGroupDirective).ngSubmit;
  private changes = toSignal(
    toObservable(this.rows).pipe(switchMap((rows) => merge(rows.events, this.submits))),
  );
  drawn = computed(() => {
    this.changes();
    return [...this.rows().controls];
  });
  options = computed(() => {
    const list = this.employees().map((e) => ({
      id: e.id,
      name: e.departmentName ? `${e.fullName} — ${e.departmentName}` : e.fullName,
    }));
    const missing = this.saved()
      .filter((p) => p.userId && !list.some((e) => e.id === p.userId))
      .map((p) => ({ id: p.userId!, name: p.name }));
    return [...missing, ...list];
  });

  add() {
    const roles = this.allowedRoles();
    this.rows().push(personForm(roles.length === 1 ? { role: roles[0] } : undefined));
    this.rows().markAsDirty();
  }

  remove(index: number) {
    this.rows().removeAt(index);
    this.rows().markAsDirty();
  }
}
