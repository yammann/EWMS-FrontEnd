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
import { StudyAccess } from '../../data-access/study-access';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  STUDY_TRACKS,
  StudyBranch,
  StudyBranchInput,
  StudyTrack,
} from '../../data-access/studies.models';

/**
 * أفرع الدراسات (المركزية والأفرع الجغرافية) تحت فرع الدراسات: الرمز يبدأ به كود المشروع، والمسار يحدد سير الدراسة.
 * فرع له طلبات (inUse) لا يتغير رمزه ولا مساره ولا يُحذف — يُعطَّل.
 */
@Component({
  selector: 'app-study-branches-panel',
  imports: [
    SearchSelect,
    SelectOption,
    ReactiveFormsModule,
    Alert,
    EmptyState,
    Modal,
    FormActions,
    RowActions,
  ],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 16px; }
    .check { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; }
    .check input { margin-top: 3px; }
    .check span { display: grid; gap: 2px; }
  `,
  ],
  templateUrl: './study-branches-panel.html',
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
    isActive: [true],
  });

  crud = new CrudPage<StudyBranch, StudyBranchInput>({
    live: 'studies',
    load: () => this.service.studyBranches(),
    create: (body) => this.service.createStudyBranch(body),
    update: (id, body) => this.service.updateStudyBranch(id, body),
    remove: (item) => this.service.deleteStudyBranch(item.id),
    can: {
      create: () => this.can().createLookup,
      edit: () => this.can().editLookup,
      delete: () => this.can().deleteLookup,
    },
    onOpen: (item) => {
      this.form.reset({
        branchId: item?.branchId ?? 0,
        name: item?.name ?? '',
        code: item?.code ?? 0,
        track: (item?.track ?? 2) as StudyTrack,
        isActive: item?.isActive ?? true,
      });
      for (const control of [this.form.controls.code, this.form.controls.track]) {
        if (item?.inUse) control.disable();
        else control.enable();
      }
      const branch = this.form.controls.branchId;
      branch.setValidators(!item && this.orgWide ? [Validators.min(1)] : []);
      branch.updateValueAndValidity();
    },
    messages: {
      saved: 'تم الحفظ',
      deleted: 'حُذف فرع الدراسة',
      plural: 'أفرع الدراسات',
      confirmDelete: (item) => `حذف فرع الدراسة «${item.name}»؟`,
    },
  });

  constructor() {
    if (this.orgWide)
      this.lookups
        .branchOptions()
        .pipe(orEmpty(() => undefined))
        .subscribe((b) => this.branches.set(b));
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const creating = this.crud.dialog()?.mode === 'create';
    this.crud.save({
      ...(creating && this.orgWide ? { branchId: v.branchId } : {}),
      name: v.name.trim(),
      code: v.code,
      track: v.track,
      isActive: v.isActive,
    });
  }
}
