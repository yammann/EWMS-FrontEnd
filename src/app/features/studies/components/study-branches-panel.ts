import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppPermission } from '@core/constants/access';
import { orEmpty } from '@core/http/or-empty';
import { Branch } from '@core/models/ewms.models';
import { AuthService } from '@core/services/auth.service';
import { LookupsService } from '@core/services/lookups.service';
import { integer } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { CrudPage } from '@shared/ui/crud-page';
import { EmptyState } from '@shared/ui/empty-state';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { RowActions } from '@shared/ui/row-actions';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { StudyAccess } from '../data-access/study-access';
import { StudyLookupsService } from '../data-access/study-lookups.service';
import { STUDY_TRACKS, StudyBranch, StudyBranchInput, StudyTrack } from '../data-access/studies.models';

/**
 * أفرع الدراسات (المركزية والأفرع الجغرافية) تحت فرع الدراسات: الرمز يبدأ به كود المشروع، والمسار يحدد سير الدراسة.
 * فرع له طلبات (inUse) لا يتغير رمزه ولا مساره ولا يُحذف — يُعطَّل.
 */
@Component({
  selector: 'app-study-branches-panel',
  imports: [SearchSelect, SelectOption, ReactiveFormsModule, Alert, EmptyState, Modal, FormActions, RowActions],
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
          <h2>أفرع الدراسات <span class="count">({{ crud.items().length }})</span></h2>
          <p>يُختار منها فرع الدراسة في الطلب. رمز الفرع يبدأ به كود المشروع، والفرع الجغرافي يسير بالسلسلة كاملة كالمركزية (طلب، تكليف، رد، ديوان، أمر بدء، مشروع) ويعبّئها التنسيق والارتباط.</p>
        </div>
        @if (can().createLookup) { <button class="btn" type="button" (click)="crud.openCreate()">+ فرع دراسة</button> }
      </div>

      @if (crud.loading()) { <app-empty-state>جارٍ التحميل…</app-empty-state> }
      @else if (!crud.items().length && !crud.loadError()) { <app-empty-state>لا توجد أفرع دراسة بعد</app-empty-state> }
      @else if (crud.items().length) {
        <div class="table-wrap"><table>
          <thead><tr>
            <th>الرمز</th><th>الاسم</th>
            @if (orgWide) { <th>الفرع في النظام</th> }
            <th>المسار</th><th>الحالة</th><th class="actions-th"></th>
          </tr></thead>
          <tbody>
            @for (b of crud.items(); track b.id) {
              <tr>
                <td class="mono">{{ b.code }}</td>
                <td><span class="cell-strong">{{ b.name }}</span></td>
                @if (orgWide) { <td>{{ b.branchName }}</td> }
                <td>{{ b.trackName }}</td>
                <td>
                  @if (b.isActive) { <span class="status-badge status-active"><span class="status-badge-dot"></span>فعّال</span> }
                  @else { <span class="status-badge status-draft">معطّل</span> }
                </td>
                <td><app-row-actions [canEdit]="can().editLookup" [canDelete]="can().deleteLookup && !b.inUse"
                                     [deleting]="crud.deletingId() === b.id" (edit)="crud.openEdit(b)" (remove)="crud.remove(b)" /></td>
              </tr>
            }
          </tbody>
        </table></div>
      }
    </section>

    @if (crud.dialog(); as dlg) {
      <app-modal [heading]="dlg.mode === 'edit' ? 'تعديل فرع الدراسة' : 'إضافة فرع دراسة'" [busy]="crud.saving()" (closed)="crud.close()">
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="modal-body form-stack">
            <app-alert [message]="crud.formError()" />
            @if (dlg.mode === 'create' && orgWide) {
              <label class="form-field"><span class="form-label">الفرع في النظام</span>
                <app-select formControlName="branchId">
                  <option [ngValue]="0" disabled>اختر الفرع…</option>
                  @for (b of systemBranches(); track b.id) { <option [ngValue]="b.id">{{ b.name }}</option> }
                </app-select></label>
            }
            <label class="form-field"><span class="form-label">الاسم</span><input formControlName="name" maxlength="100"></label>
            <div class="form-grid-2">
              <label class="form-field"><span class="form-label">الرمز</span>
                <input type="number" formControlName="code" min="0" max="99" step="1">
                <small class="hint">من 0 إلى 99، فريد في الفرع — يبدأ به كود المشروع.</small></label>
              <label class="form-field"><span class="form-label">المسار</span>
                <app-select formControlName="track">@for (t of tracks; track t.value) { <option [ngValue]="t.value">{{ t.label }}</option> }</app-select></label>
            </div>
            @if (dlg.item?.inUse) { <p class="hint">لهذا الفرع طلبات: لا يتغير رمزه ولا مساره ولا يُحذف.</p> }
            <label class="check"><input type="checkbox" formControlName="isActive">
              <span><strong>فعّال</strong><small class="hint">المعطّل يبقى في السجلات القديمة ولا يظهر في الطلبات الجديدة.</small></span></label>
          </div>
          <app-form-actions [busy]="crud.saving()" [disabled]="form.invalid" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="crud.close()" />
        </form>
      </app-modal>
    }
  `
})
export class StudyBranchesPanel {
  private service = inject(StudyLookupsService);
  private lookups = inject(LookupsService);

  can = inject(StudyAccess).can;
  tracks = STUDY_TRACKS;
  /** من يتصفح المؤسسة يختار الفرع في النظام عند الإنشاء */
  orgWide = inject(AuthService).hasPermission(AppPermission.ViewOrganizationDashboard);
  private branches = signal<Branch[]>([]);
  systemBranches = computed(() => this.branches());

  form = inject(FormBuilder).nonNullable.group({
    branchId: [0],
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    code: [0, [Validators.required, Validators.min(0), Validators.max(99), integer]],
    track: [2 as StudyTrack],
    isActive: [true]
  });

  crud = new CrudPage<StudyBranch, StudyBranchInput>({
    live: 'studies',
    load: () => this.service.studyBranches(),
    create: body => this.service.createStudyBranch(body),
    update: (id, body) => this.service.updateStudyBranch(id, body),
    remove: item => this.service.deleteStudyBranch(item.id),
    can: { create: () => this.can().createLookup, edit: () => this.can().editLookup, delete: () => this.can().deleteLookup },
    onOpen: item => {
      this.form.reset({
        branchId: item?.branchId ?? 0, name: item?.name ?? '', code: item?.code ?? 0,
        track: (item?.track ?? 2) as StudyTrack, isActive: item?.isActive ?? true
      });
      for (const control of [this.form.controls.code, this.form.controls.track]) {
        if (item?.inUse) control.disable(); else control.enable();
      }
      const branch = this.form.controls.branchId;
      branch.setValidators(!item && this.orgWide ? [Validators.min(1)] : []);
      branch.updateValueAndValidity();
    },
    messages: {
      saved: 'تم الحفظ', deleted: 'حُذف فرع الدراسة', plural: 'أفرع الدراسات',
      confirmDelete: item => `حذف فرع الدراسة «${item.name}»؟`
    }
  });

  constructor() {
    if (this.orgWide) this.lookups.branchOptions().pipe(orEmpty(() => undefined)).subscribe(b => this.branches.set(b));
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const creating = this.crud.dialog()?.mode === 'create';
    this.crud.save({
      ...(creating && this.orgWide ? { branchId: v.branchId } : {}),
      name: v.name.trim(), code: v.code, track: v.track, isActive: v.isActive
    });
  }
}
