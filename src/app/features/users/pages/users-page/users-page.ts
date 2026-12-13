import { Pagination } from '@core/utils/pagination';
import { RowActions } from '@shared/ui/row-actions';
import { StatTile } from '@shared/ui/stat-tile';
import { AdminHeader } from '@shared/ui/admin-header';
import { Alert } from '@shared/ui/alert';
import { CrudPage } from '@shared/ui/crud-page';
import { Pager } from '@shared/ui/pager';
import { CommonModule } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { formatPhone, isValidPhone } from '@core/utils/phone';
import { PASSWORD_HINT, passwordValidator } from '@core/utils/password';
import { utcDate } from '@core/utils/format';
import { searchMatcher } from '@core/utils/text-search';
import { ListSearch } from '@shared/ui/list-search';
import { forkJoin, map } from 'rxjs';
import { orEmpty } from '@core/http/or-empty';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Branch, Department, Office, Role, User } from '@core/models/ewms.models';
import { UserService } from '../../data-access/user.service';
import { LookupsService } from '@core/services/lookups.service';
import { AuthService } from '@core/services/auth.service';
import { AppPermission } from '@core/constants/access';
import { Modal } from '@shared/ui/modal';
import { Icon } from '@shared/ui/icon';
import {
  UserPlacement,
  buildUserFormData,
  hasAssignmentConflict,
  placementForRole,
} from '../../utils/user-form';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { FormActions } from '@shared/ui/form-actions';
import { EmptyState } from '@shared/ui/empty-state';

@Component({
  selector: 'app-users-page',
  imports: [
    EmptyState,
    FormActions,
    SearchSelect,
    SelectOption,
    Icon,
    Alert,
    RowActions,
    StatTile,
    AdminHeader,
    CommonModule,
    ReactiveFormsModule,
    Modal,
    Pager,
    ListSearch,
  ],
  templateUrl: './users-page.html',
  styleUrl: './users-page.scss',
})
export class UsersPage {
  private userService = inject(UserService);
  private lookups = inject(LookupsService);
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);

  branches = signal<Branch[]>([]);
  departments = signal<Department[]>([]);
  offices = signal<Office[]>([]);
  roles = signal<Role[]>([]);
  /**
   * القوائم المساعدة التي لم تُحمَّل (غالباً لنقص صلاحية عرضها): قائمة الموظفين لا تتوقف عليها (2026-10-13 — كان رفض
   * قائمة الأدوار يُخفي الموظفين كلهم)، والنموذج يقول ما ينقص، والتعديل يُبقي القيم الحالية للموظف ظاهرة.
   */
  missing = signal<string[]>([]);
  missingText = computed(() => this.missing().join('، '));
  private miss = (label: string) => () =>
    this.missing.update((list) => (list.includes(label) ? list : [...list, label]));
  phone = formatPhone;
  utc = utcDate;

  createForm = this.fb.group({
    officeId: [''],
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    personalIdNumber: ['', [Validators.maxLength(20), Validators.pattern(/^\s*[A-Za-z0-9-]*\s*$/)]],
    phoneNumber: [
      '',
      (c: AbstractControl<string | null>) => (isValidPhone(c.value) ? null : { phone: true }),
    ],
    password: ['', passwordValidator()],
    roleId: ['', Validators.required],
    departmentId: [''],
    branchId: [''],
  });

  editForm = this.fb.group({
    officeId: [''],
    fullName: ['', [Validators.required, Validators.minLength(3)]],
    email: ['', [Validators.required, Validators.email]],
    personalIdNumber: ['', [Validators.maxLength(20), Validators.pattern(/^\s*[A-Za-z0-9-]*\s*$/)]],
    phoneNumber: [
      '',
      (c: AbstractControl<string | null>) => (isValidPhone(c.value) ? null : { phone: true }),
    ],
    password: ['', passwordValidator(true)],
    roleId: ['', Validators.required],
    departmentId: [''],
    branchId: [''],
    isActive: [true],
  });

  canCreate = computed(() => this.auth.hasPermission(AppPermission.CreateUser));
  canEdit = computed(() => this.auth.hasPermission(AppPermission.EditUser));
  canDelete = computed(() => this.auth.hasPermission(AppPermission.DeleteUser));

  crud = new CrudPage<User, FormData>({
    live: 'org',
    // المستخدمون + قوائم النموذج (الفروع/الأقسام/المكاتب/الأدوار من التخزين المشترك إن كانت حديثة)
    load: () => {
      this.missing.set([]);
      return forkJoin({
        users: this.userService.getAll(),
        branches: this.lookups.branchOptions().pipe(orEmpty(this.miss('الفروع'))),
        departments: this.lookups.departments().pipe(orEmpty(this.miss('الأقسام'))),
        offices: this.lookups.offices().pipe(orEmpty(this.miss('المكاتب'))),
        roles: this.lookups.roles().pipe(orEmpty(this.miss('الأدوار'))),
      }).pipe(
        map((r) => {
          this.branches.set(r.branches);
          this.departments.set(r.departments);
          this.offices.set(r.offices);
          this.roles.set(r.roles);
          return r.users;
        }),
      );
    },
    create: (body) => this.userService.create(body),
    update: (id, body) => this.userService.update(id, body),
    remove: (u) => this.userService.delete(u.id),
    can: { create: this.canCreate, edit: this.canEdit, delete: this.canDelete },
    onOpen: (user) =>
      user ? this.fillEdit(user) : (this.createForm.reset(), this.applyPlacement(this.createForm)),
    onRefresh: () => this.lookups.invalidate(),
    messages: {
      saved: (_, mode) =>
        mode === 'create' ? 'تم إنشاء المستخدم بنجاح' : 'تم تعديل المستخدم بنجاح',
      deleted: 'تم حذف المستخدم بنجاح',
      plural: 'المستخدمين',
      confirmLabel: 'تأكيد الحذف',
      confirmDelete: (u) =>
        `هل أنت متأكد من حذف المستخدم "${u.fullName}"؟ لا يمكن التراجع عن هذا الإجراء.`,
    },
  });

  users = this.crud.items;
  search = signal('');
  /** البحث بالاسم أو البريد أو الرقم الذاتي أو الهاتف أو الدور أو المكتب أو القسم أو الفرع */
  filtered = computed(() => {
    const match = searchMatcher(this.search());
    return this.users().filter((u) =>
      match(
        u.fullName,
        u.email,
        u.personalIdNumber,
        u.phoneNumber,
        u.roleName,
        u.officeName,
        u.departmentName,
        u.branchName,
      ),
    );
  });
  pager = new Pagination(() => this.filtered());
  setSearch(text: string) {
    this.search.set(text);
    this.pager.reset();
  }
  /** نوع النافذة المفتوحة */
  mode = computed(() => this.crud.dialog()?.mode ?? null);

  /** الموظف قيد التعديل — قيمه الحالية خيارٌ وحيد إن لم تُحمَّل القائمة الكاملة (فلا يظهر الحقل فارغاً ولا تضيع قيمته) */
  private editing = computed(() => {
    const d = this.crud.dialog();
    return d?.mode === 'edit' ? d.item : null;
  });
  /** الموظف المفتوح للتعديل مقفل مؤقتاً (محاولات دخول خاطئة) — تعيين كلمة مرور جديدة يفك القفل */
  editingLockedUntil = computed(() => this.editing()?.lockedUntil ?? null);
  passwordHint = PASSWORD_HINT;
  roleList = computed<Pick<Role, 'id' | 'name'>[]>(() => {
    const u = this.editing();
    return this.roles().length || !u ? this.roles() : [{ id: u.roleId, name: u.roleName }];
  });
  branchList = computed<Branch[]>(() => {
    const u = this.editing();
    return this.branches().length || !u?.branchId
      ? this.branches()
      : [{ id: u.branchId, name: u.branchName, description: '' }];
  });
  private departmentList = computed<Department[]>(() => {
    const u = this.editing();
    return this.departments().length || !u?.departmentId
      ? this.departments()
      : [
          {
            id: u.departmentId,
            name: u.departmentName,
            branchId: u.branchId ?? 0,
            branchName: u.branchName,
            description: '',
          },
        ];
  });
  private officeList = computed<Office[]>(() => {
    const u = this.editing();
    return this.offices().length || !u?.officeId
      ? this.offices()
      : [
          {
            id: u.officeId,
            name: u.officeName,
            departmentId: u.departmentId ?? 0,
            departmentName: u.departmentName,
            branchId: u.branchId ?? 0,
            branchName: u.branchName,
            description: '',
          },
        ];
  });

  stats = computed(() => {
    const users = this.users();

    return {
      total: users.length,
      active: users.filter((u) => u.isActive).length,
      inactive: users.filter((u) => !u.isActive).length,
      // بلا صلاحية عرض الأدوار: عدد الأدوار المختلفة بين الموظفين المعروضين
      roles: this.roles().length || new Set(users.map((u) => u.roleId)).size,
    };
  });

  constructor() {
    // تغيير الدور يحدد أي الحقول (فرع/قسم/مكتب) مطلوبة
    this.createForm.controls.roleId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.applyPlacement(this.createForm));
    this.editForm.controls.roleId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.applyPlacement(this.editForm));
  }

  private fillEdit(user: User) {
    this.editForm.patchValue({
      officeId: user.officeId ? String(user.officeId) : '',
      fullName: user.fullName,
      email: user.email,
      personalIdNumber: user.personalIdNumber ?? '',
      phoneNumber: user.phoneNumber ?? '',
      password: '',
      roleId: String(user.roleId),
      departmentId: user.departmentId ? String(user.departmentId) : '',
      branchId: user.branchId ? String(user.branchId) : '',
      isActive: user.isActive,
    });
    // تفعيل الحساب وتعطيله بصلاحية منفصلة: من لا يملكها يرى الخيار معطلاً (القيمة ترسل كما هي)
    const toggle = this.editForm.controls.isActive;
    if (this.auth.hasPermission(AppPermission.ToggleUserActive)) toggle.enable();
    else toggle.disable();
    this.applyPlacement(this.editForm);
  }

  title() {
    return this.mode() === 'create' ? 'إنشاء مستخدم جديد' : 'تعديل المستخدم';
  }

  create() {
    if (this.createForm.invalid || this.crud.saving() || !this.validAssignment()) return;
    this.crud.save(
      buildUserFormData(this.createForm.value, this.placementOf(this.createForm), {
        editing: false,
      }),
    );
  }

  update() {
    if (this.editForm.invalid || this.crud.saving() || !this.validAssignment()) return;
    this.crud.save(
      buildUserFormData(this.editForm.value, this.placementOf(this.editForm), {
        editing: true,
        isActive: this.editForm.getRawValue().isActive ?? true,
      }),
    );
  }

  /* =====================================================
   * Helpers
   * ===================================================== */
  filteredDepartments(): Department[] {
    const branchId =
      this.mode() === 'create' ? this.createForm.value.branchId : this.editForm.value.branchId;

    if (!branchId) return this.departmentList();
    return this.departmentList().filter((d) => String(d.branchId) === String(branchId));
  }

  filteredOffices(): Office[] {
    const form = this.mode() === 'create' ? this.createForm : this.editForm;
    return this.officeList().filter((o) => o.departmentId === Number(form.value.departmentId));
  }

  branchChanged() {
    const form = this.mode() === 'create' ? this.createForm : this.editForm;
    form.patchValue({ departmentId: '', officeId: '' });
  }

  departmentChanged() {
    const form = this.mode() === 'create' ? this.createForm : this.editForm;
    form.patchValue({ officeId: '' });
  }

  /* مكان الموظف (فرع / قسم / مكتب): القواعد في utils/user-form.ts */
  private activeForm(): FormGroup {
    return this.mode() === 'create' ? this.createForm : this.editForm;
  }

  /** قيمة حقل الدور نفسه وليس form.value: داخل valueChanges للدور لم تُحدَّث قيمة النموذج بعد */
  private placementOf(form: FormGroup): UserPlacement {
    const role = this.roleList().find((r) => String(r.id) === String(form.get('roleId')?.value));
    return placementForRole(role?.name);
  }

  placement(): UserPlacement {
    return this.placementOf(this.activeForm());
  }

  // الحقول المخفية (دور SuperAdmin) تُفرَّغ؛ لا حقل إجباري
  private applyPlacement(form: FormGroup) {
    const placement = this.placementOf(form);
    const fields: [string, boolean][] = [
      ['branchId', placement.needsBranch],
      ['departmentId', placement.needsDepartment],
      ['officeId', placement.needsOffice],
    ];
    for (const [name, shown] of fields) {
      const control = form.get(name)!;
      control.setValidators(null);
      if (!shown) control.setValue('', { emitEvent: false });
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  /** التعارض فقط (قسم خارج الفرع المختار، أو مكتب خارج القسم المختار) — الفراغ مسموح */
  private validAssignment(): boolean {
    if (!hasAssignmentConflict(this.activeForm().value, this.departments(), this.offices()))
      return true;
    this.crud.fail('تحقق من تبعية القسم للفرع والمكتب للقسم');
    return false;
  }
}
