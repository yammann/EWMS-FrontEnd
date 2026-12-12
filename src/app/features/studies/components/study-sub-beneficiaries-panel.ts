import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { orEmpty } from '@core/http/or-empty';
import { Pagination } from '@core/utils/pagination';
import { Alert } from '@shared/ui/alert';
import { CrudPage } from '@shared/ui/crud-page';
import { EmptyState } from '@shared/ui/empty-state';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { RowActions } from '@shared/ui/row-actions';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { StudyAccess } from '../data-access/study-access';
import { StudyLookupsService } from '../data-access/study-lookups.service';
import { StudyLookup, StudySubBeneficiary, StudySubBeneficiaryInput } from '../data-access/studies.models';

/**
 * الجهات الفرعية (2026-12-10): كل جهة فرعية تتبع جهة مستفيدة رئيسية، واسمها فريد داخلها، وتُختار في طلب تجهيز الدراسة.
 * المختارة في طلبات (inUse) لا تُحذف ولا تنتقل إلى جهة رئيسية أخرى: تُعطَّل أو يُعدَّل اسمها.
 */
@Component({
  selector: 'app-study-sub-beneficiaries-panel',
  imports: [SearchSelect, SelectOption, ReactiveFormsModule, Alert, EmptyState, Modal, FormActions, Pager, RowActions],
  styleUrls: ['../../../shared/styles/page-base.scss', '../../../shared/styles/data-tools.scss', '../../../shared/styles/list-tools.scss'],
  styles: [`
    :host { display: grid; gap: 16px; }
    .check { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; }
    .check input { margin-top: 3px; }
    .check span { display: grid; gap: 2px; }
  `],
  template: `
    <app-alert [message]="crud.loadError()" retryLabel="إعادة المحاولة" (retry)="crud.refresh()" />

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>الجهات الفرعية <span class="count">({{ filtered().length }})</span></h2>
          <p>تتبع كل جهة فرعية جهة مستفيدة رئيسية، وتظهر في الطلب بعد اختيار جهتها. المختارة في طلبات لا تُحذف ولا تنتقل إلى جهة رئيسية أخرى — عطّلها بدلاً من ذلك.</p>
        </div>
        @if (can().createLookup) { <button class="btn" type="button" (click)="crud.openCreate()">+ جهة فرعية</button> }
      </div>

      <div class="filters-row">
        <app-select #m (change)="mainFilter.set(+m.value); pager.reset()" aria-label="الجهة الرئيسية">
          <option value="0" [selected]="!mainFilter()">كل الجهات الرئيسية</option>
          @for (b of mainOptions(); track b.id) { <option [value]="b.id" [selected]="mainFilter() === b.id">{{ b.name }}</option> }
        </app-select>
      </div>

      @if (crud.loading()) { <app-empty-state>جارٍ التحميل…</app-empty-state> }
      @else if (!filtered().length && !crud.loadError()) {
        <app-empty-state>{{ mainFilter() ? 'لا جهات فرعية لهذه الجهة' : 'لا توجد جهات فرعية بعد' }}</app-empty-state>
      }
      @else if (filtered().length) {
        <div class="table-wrap"><table>
          <thead><tr><th>الجهة الرئيسية</th><th>الجهة الفرعية</th><th>الحالة</th><th class="actions-th"></th></tr></thead>
          <tbody>
            @for (s of pager.items(); track s.id) {
              <tr>
                <td>{{ s.mainBeneficiaryName }} @if (s.mainBeneficiaryCode) { <small class="hint" dir="auto">({{ s.mainBeneficiaryCode }})</small> }</td>
                <td><span class="cell-strong">{{ s.name }}</span></td>
                <td>
                  @if (s.isActive) { <span class="status-badge status-active"><span class="status-badge-dot"></span>فعّال</span> }
                  @else { <span class="status-badge status-draft">معطّل</span> }
                </td>
                <td><app-row-actions [canEdit]="can().editLookup" [canDelete]="can().deleteLookup && !s.inUse"
                                     [deleting]="crud.deletingId() === s.id" (edit)="crud.openEdit(s)" (remove)="crud.remove(s)" /></td>
              </tr>
            }
          </tbody>
        </table></div>
        <app-pager [sizes]="pager.sizes" [page]="pager.page()" [pageSize]="pager.size()" [total]="pager.total()"
                   (pageChange)="pager.go($event)" (sizeChange)="pager.setSize($event)" />
      }
    </section>

    @if (crud.dialog(); as dlg) {
      <app-modal [heading]="dlg.mode === 'edit' ? 'تعديل جهة فرعية' : 'إضافة جهة فرعية'" [busy]="crud.saving()" (closed)="crud.close()">
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="modal-body form-stack">
            <app-alert [message]="crud.formError()" />
            <app-alert [message]="mainError()" retryLabel="إعادة المحاولة" (retry)="loadMain()" />
            <label class="form-field"><span class="form-label">الجهة المستفيدة الرئيسية</span>
              <app-select formControlName="mainBeneficiaryId">
                <option [ngValue]="0" disabled>اختر الجهة الرئيسية…</option>
                @for (b of formMainOptions(); track b.id) {
                  <option [ngValue]="b.id">{{ b.name }}{{ b.isActive ? '' : ' (معطّلة)' }}</option>
                }
              </app-select>
              @if (form.controls.mainBeneficiaryId.touched && form.controls.mainBeneficiaryId.invalid) {
                <small class="form-error">اختر الجهة الرئيسية</small>
              }
              @if (dlg.item?.inUse) { <small class="hint">مختارة في طلبات: لا تنتقل إلى جهة رئيسية أخرى.</small> }
            </label>
            <label class="form-field"><span class="form-label">اسم الجهة الفرعية (اللواء — الإدارة)</span>
              <input formControlName="name" maxlength="200">
              <small class="hint">فريد داخل جهته الرئيسية.</small></label>
            <label class="check"><input type="checkbox" formControlName="isActive">
              <span><strong>فعّال</strong><small class="hint">المعطّلة تبقى في الطلبات السابقة ولا تظهر في الطلبات الجديدة.</small></span></label>
          </div>
          <app-form-actions [busy]="crud.saving()" [disabled]="form.invalid" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="crud.close()" />
        </form>
      </app-modal>
    }
  `
})
export class StudySubBeneficiariesPanel {
  private service = inject(StudyLookupsService);

  can = inject(StudyAccess).can;
  /** الجهات الرئيسية كلها (الفعّالة والمعطّلة) للتصفية ولنموذج الإضافة والتعديل */
  private mains = signal<StudyLookup[]>([]);
  mainOptions = this.mains.asReadonly();
  mainError = signal('');
  mainFilter = signal(0);
  /** في النموذج: الفعّالة، وتبقى جهة الجهة الفرعية المحفوظة ظاهرة ولو عُطّلت */
  formMainOptions = computed(() => {
    const current = this.crud.dialog()?.item?.mainBeneficiaryId;
    return this.mains().filter(b => b.isActive || b.id === current);
  });

  form = inject(FormBuilder).nonNullable.group({
    mainBeneficiaryId: [0, [Validators.required, Validators.min(1)]],
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    isActive: [true]
  });

  crud = new CrudPage<StudySubBeneficiary, StudySubBeneficiaryInput>({
    live: 'studies',
    load: () => this.service.subBeneficiaries(),
    create: body => this.service.createSubBeneficiary(body),
    update: (id, body) => this.service.updateSubBeneficiary(id, body),
    remove: item => this.service.deleteSubBeneficiary(item.id),
    can: { create: () => this.can().createLookup, edit: () => this.can().editLookup, delete: () => this.can().deleteLookup },
    onOpen: item => {
      this.form.reset({
        mainBeneficiaryId: item?.mainBeneficiaryId ?? (this.mainFilter() || 0),
        name: item?.name ?? '', isActive: item?.isActive ?? true
      });
      const main = this.form.controls.mainBeneficiaryId;
      if (item?.inUse) main.disable(); else main.enable();
    },
    messages: {
      saved: 'تم الحفظ', deleted: 'حُذفت الجهة الفرعية', plural: 'الجهات الفرعية',
      confirmDelete: item => `حذف الجهة الفرعية «${item.name}» من «${item.mainBeneficiaryName}»؟`
    }
  });

  filtered = computed(() => {
    const main = this.mainFilter();
    return main ? this.crud.items().filter(s => s.mainBeneficiaryId === main) : this.crud.items();
  });
  pager = new Pagination(() => this.filtered());

  constructor() { this.loadMain(); }

  loadMain() {
    this.mainError.set('');
    this.service.lookup('beneficiaries').pipe(orEmpty(() => this.mainError.set('تعذّر تحميل الجهات المستفيدة الرئيسية.')))
      .subscribe(list => this.mains.set(list));
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.crud.save({ mainBeneficiaryId: v.mainBeneficiaryId, name: v.name.trim(), isActive: v.isActive });
  }
}
