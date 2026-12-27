import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { map } from 'rxjs';
import { orEmpty } from '@core/http/or-empty';
import { Department, DepartmentKind } from '@core/models/ewms.models';
import { LookupsService } from '@core/services/lookups.service';
import { localDateInput } from '@core/utils/format';
import { integer } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Icon } from '@shared/ui/icon';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  ResponseStaff,
  StudyEmployee,
  StudyItem,
  StudyLookup,
  StudyStartOrder,
  StudyStartOrderInput,
  StudyTrack,
} from '../../data-access/studies.models';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { dateOnly } from '../../utils/document-meta';
import { ItemRow, itemRow, itemValue, optional } from '../../utils/form-rows';
import {
  OUTSIDE_MANAGER,
  OUTSIDE_MANAGER_HINT,
  OUTSIDE_MANAGER_OPTION,
  managerChoice,
  managerPayload,
  outsideManagerNeedsName,
} from '../../utils/external-manager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

import { DateInput } from '@shared/ui/date-input';
/** معاملة الديوان الموافَق عليها لإصدار أمر البدء، مع بيانات التكليف الموروثة */
export interface StartOrderParent {
  diwanTransactionId?: number;
  diwanNumber?: string;
  branchId: number;
  proposedManagerUserId: number | null;
  /** مدير مقترح في الرد من خارج النظام (بديل proposedManagerUserId) */
  proposedExternalManagerName?: string | null;
  /** 2 = فرع جغرافي: القسم المختص = القسم المتابع (التنسيق والارتباط)، والمدير رئيسه، والكوادر اختيارية */
  track?: number;
  /** القسم المتابع في التكليف: القسم المختص الوحيد المقبول لأمر بدء الفرع الجغرافي */
  followingDepartmentId?: number | null;
  /** من جزء التخطيط في الرد: المدة اللازمة بالأيام التقويمية، تُحسب منها الحد الأقصى للإنهاء */
  requiredDays?: number | null;
  /** من الرد: الموارد اللوجستية، تُنسخ موارد للأمر */
  resources?: StudyItem[];
  /** من الرد: تقدير الكوادر (اختصاص وعدد)، يُنسخ كوادر للأمر */
  staffEstimates?: ResponseStaff[];
  /** الجهة المستفيدة وفرعيتها: يُقترح منهما اسم المشروع في الأمر الجديد */
  mainBeneficiary?: string;
  subBeneficiary?: string | null;
}

/** اسم المشروع المقترح: «دراسة الجهة — الفرعية» كالاسم الذي يضعه الخادم لأمر بلا اسم (StudyRules.DefaultProjectName) */
export function suggestedProjectName(main?: string | null, sub?: string | null): string {
  const parts = [main, sub].map((x) => x?.trim()).filter(Boolean);
  return parts.length ? ('دراسة ' + parts.join(' — ')).slice(0, 200) : '';
}

/** yyyy-MM-dd + أيام تقويمية */
const plusDays = (date: string, days: number) => {
  const [y, m, d] = date.split('-').map(Number);
  return localDateInput(new Date(y, m - 1, d + days));
};

type StaffRow = FormGroup<{ disciplineId: FormControl<number>; staffCount: FormControl<number> }>;

const deadlineAfterStart = (g: AbstractControl): ValidationErrors | null => {
  const { studyStartDate, studyDeadline } = g.getRawValue() as {
    studyStartDate: string;
    studyDeadline: string;
  };
  return studyStartDate && studyDeadline && studyDeadline < studyStartDate
    ? { deadline: true }
    : null;
};
/** موظف من القائمة أو «من خارج النظام» (-1)؛ 0 = لم يُختر */
const managerPicked = (c: AbstractControl): ValidationErrors | null =>
  c.value ? null : { required: true };

/**
 * أمر بدء دراسة المشروع (PIO) — حقول النموذج الورقي: القسم المختص، منسق المشروع، تاريخ البدء والحد الأقصى للإنهاء،
 * الموارد، والكوادر الهندسية المخصصة: عدد من كل اختصاص بلا أسماء (قرار المستخدم 2026-12-15، كتقدير الرد).
 * واسم المشروع (2026-12-20): يُنشأ به المشروع تلقائياً عند اعتماد الأمر؛ يُحفظ الأمر مسودةً بدونه ولا يُرسل.
 * يوقّعه رئيس الفرع وحده؛ القسم المختص حقل في بياناته ويصير قسماً مشاركاً في المشروع.
 * الفرع الجغرافي: يصدره التنسيق والارتباط، قسمه المختص قسم التكليف المتابع، ومديره رئيس التنسيق، والكوادر اختيارية.
 */
@Component({
  selector: 'app-study-start-order-form-dialog',
  imports: [
    DateInput,
    SearchSelect,
    SelectOption,
    ReactiveFormsModule,
    Modal,
    Alert,
    FormActions,
    Icon,
  ],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  templateUrl: './start-order-form-dialog.html',
})
export class StudyStartOrderFormDialog implements OnInit {
  private service = inject(StudyDocumentsService);
  private studyLookups = inject(StudyLookupsService);
  private lookups = inject(LookupsService);
  private fb = inject(FormBuilder);
  private orgWide =
    inject(AuthService, { optional: true })?.hasPermission(
      AppPermission.ViewOrganizationDashboard,
    ) ?? false;

  parent = input.required<StartOrderParent>();
  /** null = أمر جديد */
  order = input<StudyStartOrder | null>(null);
  saved = output<StudyStartOrder>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  missing = signal<string[]>([]);
  departments = signal<Department[]>([]);
  /** اسم القسم المختص المحفوظ حين لم يعد مقبولاً (ليس «مركزياً إدارياً») */
  staleCompetent = signal('');
  disciplines = signal<StudyLookup[]>([]);
  /** منسق المشروع: موظفو الفرع، أو رؤساء التنسيق والارتباط للفرع الجغرافي */
  managers = signal<Pick<StudyEmployee, 'id' | 'fullName' | 'departmentName'>[]>([]);
  regional = computed(() => this.parent().track === StudyTrack.Coordination);
  /** أمر جديد عُبّئ من الرد: تلميحات مصدر القيم */
  fromResponse = computed(() => {
    const p = this.parent();
    if (this.order()) return { days: 0, resources: false, staff: false };
    return {
      days: p.requiredDays ?? 0,
      resources: !!p.resources?.length,
      staff: !!p.staffEstimates?.length,
    };
  });
  readonly outsideValue = OUTSIDE_MANAGER;
  readonly outsideOption = OUTSIDE_MANAGER_OPTION;
  readonly outsideHint = OUTSIDE_MANAGER_HINT;

  form = this.fb.nonNullable.group(
    {
      projectName: ['', Validators.maxLength(200)],
      competentDepartmentId: [0, Validators.min(1)],
      projectManagerUserId: [0, managerPicked],
      /** اسم المدير حين يُختار «من خارج النظام» */
      externalManagerName: ['', Validators.maxLength(200)],
      orderDate: [localDateInput(), Validators.required],
      studyStartDate: [localDateInput(), Validators.required],
      studyDeadline: ['', Validators.required],
      staff: this.fb.array<StaffRow>([]),
      resources: this.fb.array<ItemRow>([]),
    },
    {
      validators: [
        deadlineAfterStart,
        outsideManagerNeedsName('projectManagerUserId', 'externalManagerName'),
      ],
    },
  );

  outside = toSignal(
    this.form.controls.projectManagerUserId.valueChanges.pipe(map((v) => v === OUTSIDE_MANAGER)),
    { initialValue: false },
  );

  private staffValues = toSignal(this.form.controls.staff.valueChanges, { initialValue: [] });
  /** اختصاص مكرر في الكوادر (الخادم يرفضه) */
  duplicateStaff = computed(() => {
    const ids = this.staffValues()
      .map((s) => s.disciplineId ?? 0)
      .filter(Boolean);
    return new Set(ids).size !== ids.length;
  });

  ngOnInit() {
    const o = this.order();
    if (o) {
      const manager = managerChoice(o.projectManagerUserId, o.externalManagerName);
      this.form.patchValue({
        projectName: o.projectName ?? '',
        competentDepartmentId: o.competentDepartmentId,
        projectManagerUserId: manager.userId,
        externalManagerName: manager.name,
        orderDate: dateOnly(o.orderDate),
        studyStartDate: dateOnly(o.studyStartDate),
        studyDeadline: dateOnly(o.studyDeadline),
      });
      (o.staff ?? []).forEach((s) => this.addStaff(s.disciplineId, s.staffCount));
      o.resources.forEach((r) => this.form.controls.resources.push(itemRow(this.fb, r)));
    } else {
      // المدير الذي اقترحه الرد (موظف أو من خارج النظام): يُقترح هنا ويُغيَّر إن لزم
      const proposed = managerChoice(
        this.parent().proposedManagerUserId,
        this.parent().proposedExternalManagerName,
      );
      if (proposed.userId)
        this.form.patchValue({
          projectManagerUserId: proposed.userId,
          externalManagerName: proposed.name,
        });
      this.form.controls.projectName.setValue(
        suggestedProjectName(this.parent().mainBeneficiary, this.parent().subBeneficiary),
      );
      this.prefillFromResponse();
    }

    const branchId = this.parent().branchId;
    const following = this.parent().followingDepartmentId;
    if (this.regional() && following) {
      // الخادم يرفض غير قسم التكليف المتابع
      this.form.controls.competentDepartmentId.setValue(following);
      this.form.controls.competentDepartmentId.disable();
    }
    this.lookups
      .departments()
      .pipe(
        // المركزية: القسم المختص «مركزي إداري» وحده (إدارة المشاريع أو التصميم)، وإلا رده الخادم بـ 400
        map((list) =>
          list.filter(
            (d) =>
              d.branchId === branchId &&
              (this.regional() || d.kind === DepartmentKind.CentralAdministrative),
          ),
        ),
        orEmpty(() => this.addMissing('الأقسام (تحتاج «عرض الأقسام»)')),
      )
      .subscribe((list) => {
        this.departments.set(list);
        this.dropStaleCompetent(list);
      });
    if (this.regional()) {
      this.studyLookups
        .coordinationHeads(this.orgWide ? branchId : null)
        .pipe(orEmpty(() => this.addMissing('رؤساء التنسيق والارتباط')))
        .subscribe((list) => {
          this.managers.set(list);
          const manager = this.form.controls.projectManagerUserId;
          if (manager.value !== OUTSIDE_MANAGER && !list.some((h) => h.id === manager.value))
            manager.setValue(list.length === 1 ? list[0].id : 0);
        });
    } else {
      this.studyLookups
        .employees({ branchId })
        .pipe(orEmpty(() => this.addMissing('موظفو الفرع')))
        .subscribe((list) => this.managers.set(list));
    }
    this.studyLookups
      .lookup('disciplines', true)
      .pipe(orEmpty(() => this.addMissing('الاختصاصات الهندسية (تحتاج «عرض قوائم الدراسات»)')))
      .subscribe((list) => {
        // اختصاصات الأمر المحفوظ أو تقدير الرد ولو أُوقفت: تبقى ظاهرة في أسطرها
        const used = o ? (o.staff ?? []) : (this.parent().staffEstimates ?? []);
        const kept = used
          .filter((s) => !list.some((d) => d.id === s.disciplineId))
          .map((s) => ({ id: s.disciplineId, name: s.disciplineName, isActive: false }));
        this.disciplines.set([...list, ...kept]);
      });
  }

  /**
   * أمر جديد: ما حدده إشعار الرد يُنقل كما فعلنا مع منسق المشروع، ويُعدَّل إن لزم —
   * الحد الأقصى = تاريخ البدء + المدة اللازمة (ويتبع تاريخ البدء ما لم يُعدَّل يدوياً)،
   * والموارد اللوجستية موارد، وتقدير الكوادر كوادر (اختصاص وعدد).
   */
  private prefillFromResponse() {
    const p = this.parent();
    const days = p.requiredDays;
    if (days && days > 0) {
      const { studyStartDate, studyDeadline } = this.form.controls;
      studyDeadline.setValue(plusDays(studyStartDate.value, days));
      studyStartDate.valueChanges.subscribe((start) => {
        if (start && !studyDeadline.dirty) studyDeadline.setValue(plusDays(start, days));
      });
    }
    (p.resources ?? []).forEach((r) => this.form.controls.resources.push(itemRow(this.fb, r)));
    (p.staffEstimates ?? []).forEach((s) => this.addStaff(s.disciplineId, s.staffCount));
  }

  /**
   * مسودة مركزية قسمها المختص ليس «مركزياً إدارياً» (قبل قاعدة نوع القسم 2026-12-15): لا يحفظها الخادم،
   * فيُفرَّغ الحقل ويُذكر اسم القسم القديم ليختار المستخدم غيره.
   */
  private dropStaleCompetent(list: Department[]) {
    const o = this.order();
    const control = this.form.controls.competentDepartmentId;
    if (this.regional() || !o || control.value !== o.competentDepartmentId) return;
    if (list.some((d) => d.id === control.value)) return;
    this.staleCompetent.set(o.competentDepartmentName);
    control.setValue(0);
    control.markAsTouched();
  }

  private addMissing(what: string) {
    this.missing.update((m) => [...m, what]);
  }

  /** حد الخادم لأسطر الكوادر */
  readonly maxStaffRows = 100;

  addStaff(disciplineId = 0, staffCount = 1) {
    if (this.form.controls.staff.length >= this.maxStaffRows) return;
    this.form.controls.staff.push(
      this.fb.nonNullable.group({
        disciplineId: [disciplineId, Validators.min(1)],
        staffCount: [
          staffCount,
          [Validators.required, Validators.min(0), Validators.max(1000), integer],
        ],
      }),
    );
  }
  addResource() {
    if (this.form.controls.resources.length < 200)
      this.form.controls.resources.push(itemRow(this.fb));
  }
  remove(array: FormArray, index: number) {
    array.removeAt(index);
    array.markAsDirty();
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.duplicateStaff() || this.saving()) return;
    const v = this.form.getRawValue();
    const o = this.order();
    const manager = managerPayload(v.projectManagerUserId, v.externalManagerName);
    const body: StudyStartOrderInput = {
      diwanTransactionId: this.parent().diwanTransactionId,
      competentDepartmentId: v.competentDepartmentId,
      projectManagerUserId: manager.userId,
      externalManagerName: manager.outsideName,
      projectName: optional(v.projectName),
      orderDate: v.orderDate,
      studyStartDate: v.studyStartDate,
      studyDeadline: v.studyDeadline,
      staff: v.staff.map((s) => ({ disciplineId: s.disciplineId, staffCount: s.staffCount })),
      resources: this.form.controls.resources.controls.map(itemValue),
      rowVersion: o?.rowVersion ?? null,
    };
    const call = o
      ? this.service.update('startOrders', o.id, body)
      : this.service.create('startOrders', body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}
