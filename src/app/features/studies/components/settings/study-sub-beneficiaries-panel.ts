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
import { StudyAccess } from '../../data-access/study-access';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  StudyLookup,
  StudySubBeneficiary,
  StudySubBeneficiaryInput,
} from '../../data-access/studies.models';

/**
 * الجهات الفرعية (2026-12-10): كل جهة فرعية تتبع جهة مستفيدة رئيسية، واسمها فريد داخلها، وتُختار في طلب تجهيز الدراسة.
 * المختارة في طلبات (inUse) لا تُحذف ولا تنتقل إلى جهة رئيسية أخرى: تُعطَّل أو يُعدَّل اسمها.
 */
@Component({
  selector: 'app-study-sub-beneficiaries-panel',
  imports: [
    SearchSelect,
    SelectOption,
    ReactiveFormsModule,
    Alert,
    EmptyState,
    Modal,
    FormActions,
    Pager,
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
  templateUrl: './study-sub-beneficiaries-panel.html',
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
    return this.mains().filter((b) => b.isActive || b.id === current);
  });

  form = inject(FormBuilder).nonNullable.group({
    mainBeneficiaryId: [0, [Validators.required, Validators.min(1)]],
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)]],
    isActive: [true],
  });

  crud = new CrudPage<StudySubBeneficiary, StudySubBeneficiaryInput>({
    live: 'studies',
    load: () => this.service.subBeneficiaries(),
    create: (body) => this.service.createSubBeneficiary(body),
    update: (id, body) => this.service.updateSubBeneficiary(id, body),
    remove: (item) => this.service.deleteSubBeneficiary(item.id),
    can: {
      create: () => this.can().createLookup,
      edit: () => this.can().editLookup,
      delete: () => this.can().deleteLookup,
    },
    onOpen: (item) => {
      this.form.reset({
        mainBeneficiaryId: item?.mainBeneficiaryId ?? (this.mainFilter() || 0),
        name: item?.name ?? '',
        isActive: item?.isActive ?? true,
      });
      const main = this.form.controls.mainBeneficiaryId;
      if (item?.inUse) main.disable();
      else main.enable();
    },
    messages: {
      saved: 'تم الحفظ',
      deleted: 'حُذفت الجهة الفرعية',
      plural: 'الجهات الفرعية',
      confirmDelete: (item) => `حذف الجهة الفرعية «${item.name}» من «${item.mainBeneficiaryName}»؟`,
    },
  });

  filtered = computed(() => {
    const main = this.mainFilter();
    return main ? this.crud.items().filter((s) => s.mainBeneficiaryId === main) : this.crud.items();
  });
  pager = new Pagination(() => this.filtered());

  constructor() {
    this.loadMain();
  }

  loadMain() {
    this.mainError.set('');
    this.service
      .lookup('beneficiaries')
      .pipe(orEmpty(() => this.mainError.set('تعذّر تحميل الجهات المستفيدة الرئيسية.')))
      .subscribe((list) => this.mains.set(list));
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.crud.save({
      mainBeneficiaryId: v.mainBeneficiaryId,
      name: v.name.trim(),
      isActive: v.isActive,
    });
  }
}
