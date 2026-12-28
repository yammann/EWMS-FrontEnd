import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Alert } from '@shared/ui/alert';
import { CrudPage } from '@shared/ui/crud-page';
import { EmptyState } from '@shared/ui/empty-state';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { RowActions } from '@shared/ui/row-actions';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionSettingsService } from '../../data-access/supervision-settings.service';
import {
  SupervisionExecutingBranch,
  SupervisionExecutingBranchInput,
} from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';

/** الأفرع التنفيذية: الجهات التي تنفّذ المشاريع على الأرض. المستعمل في مشروع يُعطَّل ولا يُحذف (canDelete من الخادم). */
@Component({
  selector: 'app-executing-branches-panel',
  imports: [
    ReactiveFormsModule,
    Alert,
    EmptyState,
    FormActions,
    Modal,
    RowActions,
    SearchSelect,
    SelectOption,
  ],
  templateUrl: './executing-branches-panel.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
  styles: [`:host { display: grid; gap: 16px; } .check span { display: grid; gap: 2px; }`],
})
export class ExecutingBranchesPanel {
  private service = inject(SupervisionSettingsService);
  private lookups = inject(SupervisionLookupsService);

  can = inject(SupervisionAccess).can;
  branches = orgBranches();

  form = inject(FormBuilder).nonNullable.group({
    branchId: [0],
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    isActive: [true],
  });

  crud = new CrudPage<SupervisionExecutingBranch, SupervisionExecutingBranchInput>({
    live: 'supervision',
    load: () => this.lookups.executingBranches(),
    create: (body) => this.service.createExecutingBranch(body),
    update: (id, body, item) =>
      this.service.updateExecutingBranch(id, { ...body, rowVersion: item.rowVersion }),
    remove: (item) => this.service.removeExecutingBranch(item.id),
    can: { create: () => this.can().createExecutingBranch },
    onOpen: (item) => {
      this.form.reset({
        branchId: item?.branchId ?? 0,
        name: item?.name ?? '',
        isActive: item?.isActive ?? true,
      });
      const branch = this.form.controls.branchId;
      branch.setValidators(!item && this.can().orgWide ? [Validators.min(1)] : []);
      branch.updateValueAndValidity();
    },
    messages: {
      saved: 'حُفظ الفرع التنفيذي',
      deleted: 'حُذف الفرع التنفيذي',
      plural: 'الأفرع التنفيذية',
      confirmDelete: (item) => `حذف الفرع التنفيذي «${item.name}»؟`,
    },
  });

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const creating = this.crud.dialog()?.mode === 'create';
    this.crud.save({
      ...(creating && this.can().orgWide ? { branchId: v.branchId } : {}),
      name: v.name.trim(),
      isActive: v.isActive,
    });
  }
}
