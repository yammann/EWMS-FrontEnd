import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, map } from 'rxjs';
import { Alert } from '@shared/ui/alert';
import { orEmpty } from '@core/http/or-empty';
import { AppPermission } from '@core/constants/access';
import {
  Branch,
  DEPARTMENT_KINDS,
  Department,
  GENERAL_DEPARTMENT_KIND,
} from '@core/models/ewms.models';
import { AuthService } from '@core/services/auth.service';
import { LookupsService } from '@core/services/lookups.service';
import { Pagination } from '@core/utils/pagination';
import { searchMatcher } from '@core/utils/text-search';
import { ListSearch } from '@shared/ui/list-search';
import { AdminHeader } from '@shared/ui/admin-header';
import { CrudMode, CrudPage } from '@shared/ui/crud-page';
import { EntityForm } from '@shared/ui/entity-form';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { RowActions } from '@shared/ui/row-actions';
import { StatTile } from '@shared/ui/stat-tile';
import { DepartmentService } from '../../data-access/department.service';
import { Icon } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { EmptyState } from '@shared/ui/empty-state';

/** الأقسام — النمط الموحّد لصفحات الإدارة (CrudPage) */
@Component({
  selector: 'app-departments-page',
  imports: [
    EmptyState,
    SearchSelect,
    SelectOption,
    Icon,
    Alert,
    EntityForm,
    RowActions,
    StatTile,
    AdminHeader,
    CommonModule,
    ReactiveFormsModule,
    Modal,
    Pager,
    ListSearch,
  ],
  templateUrl: './departments-page.html',
  styleUrls: ['../../../../shared/styles/entity-cell.scss', './departments-page.scss'],
})
export class DepartmentsPage {
  private departmentService = inject(DepartmentService);
  private lookups = inject(LookupsService);
  private auth = inject(AuthService);

  canCreate = computed(() => this.auth.hasPermission(AppPermission.CreateDepartment));
  canEdit = computed(() => this.auth.hasPermission(AppPermission.EditDepartment));
  canDelete = computed(() => this.auth.hasPermission(AppPermission.DeleteDepartment));

  branches = signal<Branch[]>([]);
  /** قائمة الفروع لم تُحمَّل (نقص صلاحية عرضها): الجدول يبقى، والنموذج يقول ذلك ويُبقي فرع القسم الحالي عند التعديل */
  branchesMissing = signal(false);
  branchList = computed<Branch[]>(() => {
    const d = this.crud.dialog();
    return this.branches().length || d?.mode !== 'edit' || !d.item
      ? this.branches()
      : [{ id: d.item.branchId, name: d.item.branchName, description: '' }];
  });

  form = inject(FormBuilder).group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    description: [''],
    branchId: ['', Validators.required],
    /** '' = عام. يُرسل دائماً في التعديل: غيابه عند الخادم يعيد القسم «عاماً» */
    kind: [''],
  });

  kinds = DEPARTMENT_KINDS;
  generalKind = GENERAL_DEPARTMENT_KIND;

  crud = new CrudPage<Department, FormData>({
    live: 'org',
    // الأقسام + قائمة الفروع للنموذج (الفروع من التخزين المشترك إن كانت حديثة)
    load: () => {
      this.branchesMissing.set(false);
      return forkJoin({
        departments: this.departmentService.getAll(),
        branches: this.lookups.branchOptions().pipe(orEmpty(() => this.branchesMissing.set(true))),
      }).pipe(
        map((r) => {
          this.branches.set(r.branches);
          return r.departments;
        }),
      );
    },
    create: (body) => this.departmentService.create(body),
    update: (id, body) => this.departmentService.update(id, body),
    remove: (d) => this.departmentService.delete(d.id),
    can: { create: this.canCreate, edit: this.canEdit, delete: this.canDelete },
    onOpen: (d) =>
      this.form.reset({
        name: d?.name ?? '',
        description: d?.description ?? '',
        branchId: d ? String(d.branchId) : '',
        kind: d?.kind ? String(d.kind) : '',
      }),
    onRefresh: () => this.lookups.invalidate(),
    messages: {
      saved: (_, mode) => (mode === 'create' ? 'تم إنشاء القسم بنجاح' : 'تم تعديل القسم بنجاح'),
      deleted: 'تم حذف القسم بنجاح',
      plural: 'الأقسام',
      confirmLabel: 'تأكيد الحذف',
      confirmDelete: (d) =>
        `هل أنت متأكد من حذف القسم "${d.name}"؟ لا يمكن التراجع عن هذا الإجراء.`,
    },
  });

  departments = this.crud.items;
  search = signal('');
  /** فلتر النوع: '' = الكل، '0' = عام، وغيره رقم النوع */
  kindFilter = signal('');
  /** البحث باسم القسم أو وصفه أو فرعه أو نوعه، مع فلتر النوع */
  filtered = computed(() => {
    const match = searchMatcher(this.search());
    const kind = this.kindFilter();
    return this.departments().filter(
      (d) =>
        (kind === '' || String(d.kind ?? 0) === kind) &&
        match(d.name, d.description, d.branchName, this.kindName(d)),
    );
  });
  pager = new Pagination(() => this.filtered());
  setSearch(text: string) {
    this.search.set(text);
    this.pager.reset();
  }
  setKindFilter(value: string) {
    this.kindFilter.set(value);
    this.pager.reset();
  }
  kindName(d: Department): string {
    return d.kindName || this.kinds.find((k) => k.id === d.kind)?.name || this.generalKind;
  }

  stats = computed(() => {
    const departments = this.departments();
    return {
      total: departments.length,
      withDescription: departments.filter((d) => !!d.description).length,
      branchesCovered: new Set(departments.map((d) => d.branchId)).size,
      totalBranches: this.branches().length,
    };
  });

  title(mode: CrudMode) {
    return mode === 'create' ? 'إنشاء قسم جديد' : 'تعديل القسم';
  }

  save() {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const f = new FormData();
    f.append('Name', v.name ?? '');
    f.append('Description', v.description ?? '');
    f.append('BranchId', v.branchId ?? '');
    // «عام» = بلا الحقل (null عند الخادم)؛ وغيره يُرسل دائماً حتى لا يمسح التعديلُ النوعَ
    if (v.kind) f.append('Kind', v.kind);
    this.crud.save(f);
  }

  branchName(branchId: number): string {
    return this.branches().find((b) => b.id === branchId)?.name ?? 'غير محدد';
  }
}
