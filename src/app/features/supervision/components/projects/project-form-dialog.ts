import {
  Component,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SITE_PICK_ACCESS } from '@core/constants/access';
import { GOVERNORATES } from '@core/constants/governorates';
import { orEmpty } from '@core/http/or-empty';
import { AuthService } from '@core/services/auth.service';
import { SiteLookupService, SiteOption } from '@core/services/site-lookup.service';
import { localDateInput } from '@core/utils/format';
import { StudyLookupsService } from '@features/studies';
import { Alert } from '@shared/ui/alert';
import { DateInput } from '@shared/ui/date-input';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import {
  SupervisionEmployee,
  SupervisionExecutingBranch,
  SupervisionProject,
  SupervisionProjectInput,
  SupervisionReadyStudy,
} from '../../data-access/supervision.models';
import { orgBranches } from '../../utils/org-branches';
import { formReady } from '../../utils/reveal-invalid';

/** «ليست في القائمة»: يُكتب اسم الجهة نصاً */
const TYPED = -1;

type Option = { id: number; name: string };
/** القائمة الفعّالة، ومعها القيمة الحالية إن عُطِّلت بعد اختيارها */
const withCurrent = (
  list: Option[],
  id: number | null | undefined,
  name: string | null | undefined,
) => (id && name && !list.some((o) => o.id === id) ? [{ id, name }, ...list] : list);

/**
 * فتح مشروع إشراف أو تعديله. من دراسة مسلَّمة (study) تُنسخ الهوية منها وتبقى مقفلة، والمطلوب أمر التنفيذ والفرع التنفيذي.
 * مشروع قائم بلا دراسة تُدخل هويته كاملة.
 */
@Component({
  selector: 'app-supervision-project-form-dialog',
  imports: [ReactiveFormsModule, Alert, DateInput, FormActions, Modal, SearchSelect, SelectOption],
  templateUrl: './project-form-dialog.html',
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
  ],
})
export class SupervisionProjectFormDialog implements OnInit {
  private service = inject(SupervisionProjectsService);
  private lookups = inject(SupervisionLookupsService);
  private studyLookups = inject(StudyLookupsService);
  private siteLookup = inject(SiteLookupService);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** null = فتح مشروع جديد */
  project = input<SupervisionProject | null>(null);
  /** الدراسة التي يُفتح منها */
  study = input<SupervisionReadyStudy | null>(null);
  saved = output<SupervisionProject>();
  closed = output<void>();

  readonly typed = TYPED;
  readonly today = localDateInput();
  governorates = GOVERNORATES;
  workTypes = this.lookups.enum('workType');
  orgWide = inject(SupervisionAccess).can().orgWide;
  branches = orgBranches();
  canPickSite = inject(AuthService).hasAnyPermission(SITE_PICK_ACCESS);

  executing = signal<SupervisionExecutingBranch[]>([]);
  private people = signal<SupervisionEmployee[]>([]);
  private owners = signal<Option[]>([]);
  private subs = signal<Option[]>([]);
  private sites = signal<SiteOption[]>([]);
  private governorate = signal('');
  saving = signal(false);
  error = signal('');

  /** هوية المشروع من دراسته: للقراءة */
  fromStudy = computed(() => !!this.study() || !!this.project()?.studyProjectId);
  heading = computed(() =>
    this.project() ? 'تعديل المشروع' : this.study() ? 'فتح مشروع إشراف' : 'مشروع قائم بلا دراسة',
  );
  employees = computed(() =>
    withCurrent(
      this.people().map((e) => ({
        id: e.id,
        name: e.departmentName ? `${e.fullName} — ${e.departmentName}` : e.fullName,
      })),
      this.project()?.followerUserId,
      this.project()?.followerName,
    ),
  );
  ownerOptions = computed(() =>
    withCurrent(this.owners(), this.project()?.ownerBeneficiaryId, this.project()?.ownerName),
  );
  subOptions = computed(() => {
    const p = this.project();
    return p && p.ownerBeneficiaryId === this.owner()
      ? withCurrent(this.subs(), p.subBeneficiaryId, p.subOwnerName)
      : this.subs();
  });
  private owner = signal(0);
  siteOptions = computed(() => {
    const current = this.project()?.siteId;
    const code = this.governorate();
    return this.sites().filter((s) => !code || s.governorateCode === code || s.id === current);
  });
  /** موقع الدراسة يُؤخذ منها ولا يُختار */
  studySite = computed(() => this.study()?.siteName ?? null);

  form = inject(FormBuilder).nonNullable.group({
    branchId: [0],
    code: [''],
    name: [''],
    ownerBeneficiaryId: [0],
    ownerName: [''],
    subBeneficiaryId: [0],
    subOwnerName: [''],
    governorateCode: [''],
    area: ['', Validators.maxLength(200)],
    workType: [0],
    siteId: [0],
    executingBranchId: [0, Validators.min(1)],
    followerUserId: [0],
    executionOrderNumber: ['', [Validators.required, Validators.pattern(/\S/)]],
    executionOrderDate: ['', Validators.required],
    ownerContractNumber: [''],
    ownerContractDate: [''],
    notes: [''],
  });

  constructor() {
    const c = this.form.controls;
    c.branchId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      c.executingBranchId.setValue(0);
      c.followerUserId.setValue(0);
      this.loadBranchLists(id);
    });
    c.ownerBeneficiaryId.valueChanges.pipe(takeUntilDestroyed()).subscribe((id) => {
      c.subBeneficiaryId.setValue(0);
      this.ownerChosen(id);
    });
    c.governorateCode.valueChanges.pipe(takeUntilDestroyed()).subscribe((code) => {
      this.governorate.set(code);
      const site = this.sites().find((s) => s.id === c.siteId.value);
      if (site && code && site.governorateCode !== code) c.siteId.setValue(0);
    });
  }

  ngOnInit() {
    const p = this.project();
    if (!this.fromStudy()) this.requireIdentity();
    if (p) this.fill(p);
    this.governorate.set(p?.governorateCode ?? this.study()?.governorateCode ?? '');
    if (!p && this.orgWide) this.form.controls.branchId.setValidators(Validators.min(1));
    this.loadBranchLists(p?.branchId ?? 0);
    if (this.canPickSite && !this.studySite())
      this.siteLookup
        .all()
        .pipe(orEmpty(() => undefined))
        .subscribe((list) => this.sites.set(list));
  }

  invalid(name: keyof typeof this.form.controls) {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  save() {
    if (this.saving() || !formReady(this.form, this.host)) return;
    const p = this.project();
    const body = this.body();
    const call = p ? this.service.update(p.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => {
      this.toast.success(p ? 'حُفظ التعديل' : `فُتح المشروع ${saved.code}`, 'save');
      this.saved.emit(saved);
    });
  }

  private body(): SupervisionProjectInput {
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const listed = (id: number) => (id > 0 ? id : null);
    const common = {
      executingBranchId: v.executingBranchId,
      siteId: listed(v.siteId) ?? (this.canPickSite ? null : (this.project()?.siteId ?? null)),
      followerUserId: listed(v.followerUserId),
      executionOrderNumber: v.executionOrderNumber.trim(),
      executionOrderDate: v.executionOrderDate,
      ownerContractNumber: text(v.ownerContractNumber),
      ownerContractDate: v.ownerContractDate || null,
      notes: text(v.notes),
      rowVersion: this.project()?.rowVersion ?? null,
      branchId: listed(v.branchId),
    };
    const study = this.study();
    if (this.fromStudy())
      return {
        ...common,
        studyProjectId: study?.studyProjectId ?? this.project()?.studyProjectId ?? null,
        workType: study?.workType ?? this.project()!.workType,
      };
    return {
      ...common,
      code: v.code.trim(),
      name: v.name.trim(),
      ownerBeneficiaryId: listed(v.ownerBeneficiaryId),
      ownerName: v.ownerBeneficiaryId === TYPED ? text(v.ownerName) : null,
      subBeneficiaryId: listed(v.subBeneficiaryId),
      subOwnerName: v.subBeneficiaryId === TYPED ? text(v.subOwnerName) : null,
      governorateCode: v.governorateCode,
      area: text(v.area),
      workType: v.workType,
    };
  }

  private requireIdentity() {
    const c = this.form.controls;
    const filled = [Validators.required, Validators.pattern(/\S/)];
    c.code.setValidators(filled);
    c.name.setValidators(filled);
    c.governorateCode.setValidators(Validators.required);
    c.workType.setValidators(Validators.min(1));
    c.ownerBeneficiaryId.setValidators((x) => (x.value ? null : { required: true }));
    this.studyLookups
      .lookup('beneficiaries', true)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.owners.set(list));
  }

  private fill(p: SupervisionProject) {
    const owner = p.ownerBeneficiaryId ?? TYPED;
    this.form.reset(
      {
        branchId: 0,
        code: p.code,
        name: p.name,
        ownerBeneficiaryId: owner,
        ownerName: p.ownerBeneficiaryId ? '' : p.ownerName,
        subBeneficiaryId: p.subBeneficiaryId ?? (p.subOwnerName ? TYPED : 0),
        subOwnerName: p.subBeneficiaryId ? '' : (p.subOwnerName ?? ''),
        governorateCode: p.governorateCode,
        area: p.area ?? '',
        workType: p.workType,
        siteId: p.siteId ?? 0,
        executingBranchId: p.executingBranchId,
        followerUserId: p.followerUserId ?? 0,
        executionOrderNumber: p.executionOrderNumber,
        executionOrderDate: p.executionOrderDate.slice(0, 10),
        ownerContractNumber: p.ownerContractNumber ?? '',
        ownerContractDate: p.ownerContractDate?.slice(0, 10) ?? '',
        notes: p.notes ?? '',
      },
      { emitEvent: false },
    );
    this.ownerChosen(owner);
  }

  private ownerChosen(id: number) {
    const name = this.form.controls.ownerName;
    name.setValidators(id === TYPED ? [Validators.required, Validators.pattern(/\S/)] : []);
    name.updateValueAndValidity();
    this.owner.set(id);
    this.loadSubs(id);
  }

  /** الأفرع التنفيذية والموظفون من فرع المشروع؛ من يتصفح المؤسسة تُحمَّل بعد اختياره الفرع */
  private loadBranchLists(branchId: number) {
    if (this.orgWide && !branchId) return;
    const branch = this.orgWide ? branchId : null;
    const current = this.project();
    this.lookups
      .executingBranches({ branchId: branch })
      .pipe(orEmpty(() => undefined))
      .subscribe((list) =>
        this.executing.set(list.filter((b) => b.isActive || b.id === current?.executingBranchId)),
      );
    this.lookups
      .employees(branch)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.people.set(list));
  }

  private loadSubs(ownerId: number) {
    this.subs.set([]);
    if (ownerId <= 0 || this.fromStudy()) return;
    this.studyLookups
      .subBeneficiaries({ mainBeneficiaryId: ownerId, activeOnly: true })
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => {
        if (this.owner() === ownerId) this.subs.set(list);
      });
  }
}
