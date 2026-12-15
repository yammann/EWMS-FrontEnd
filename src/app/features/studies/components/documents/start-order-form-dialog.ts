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
import { Department } from '@core/models/ewms.models';
import { LookupsService } from '@core/services/lookups.service';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Icon } from '@shared/ui/icon';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  StudyEmployee,
  StudyLookup,
  StudyStartOrder,
  StudyStartOrderInput,
  StudyTrack,
} from '../../data-access/studies.models';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { dateOnly } from '../../utils/document-meta';
import { ItemRow, itemRow, itemValue } from '../../utils/form-rows';
import {
  OUTSIDE_MANAGER,
  OUTSIDE_MANAGER_HINT,
  OUTSIDE_MANAGER_OPTION,
  managerChoice,
  managerPayload,
  outsideManagerNeedsName,
} from '../../utils/external-manager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

/** معاملة الديوان الموافَق عليها لإصدار أمر البدء، مع بيانات التكليف الموروثة */
export interface StartOrderParent {
  diwanTransactionId?: number;
  diwanNumber?: string;
  branchId: number;
  proposedManagerUserId: number | null;
  /** مدير مقترح في الرد من خارج النظام (بديل proposedManagerUserId) */
  proposedExternalManagerName?: string | null;
  /** 2 = فرع جغرافي: القسم المختص = القسم المتابع (التنسيق والارتباط)، والمدير رئيسه، والمهندسون اختياريون */
  track?: number;
  /** القسم المتابع في التكليف: القسم المختص الوحيد المقبول لأمر بدء الفرع الجغرافي */
  followingDepartmentId?: number | null;
}

type EngineerRow = FormGroup<{
  engineerUserId: FormControl<number>;
  disciplineId: FormControl<number>;
}>;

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
 * أمر بدء دراسة المشروع (PIO) — حقول النموذج الورقي: القسم المختص، مدير المشروع، تاريخ البدء والحد الأقصى للإنهاء،
 * الموارد والكوادر الهندسية المخصصة. يوقّعه رئيس الفرع وحده؛ القسم المختص حقل في بياناته ويصير قسماً مشاركاً في المشروع.
 * الفرع الجغرافي: يصدره التنسيق والارتباط، قسمه المختص قسم التكليف المتابع، ومديره رئيس التنسيق، والمهندسون اختياريون.
 */
@Component({
  selector: 'app-study-start-order-form-dialog',
  imports: [SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions, Icon],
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
  employees = signal<StudyEmployee[]>([]);
  disciplines = signal<StudyLookup[]>([]);
  /** منسق المشروع: موظفو الفرع، أو رؤساء التنسيق والارتباط للفرع الجغرافي */
  managers = signal<Pick<StudyEmployee, 'id' | 'fullName' | 'departmentName'>[]>([]);
  regional = computed(() => this.parent().track === StudyTrack.Coordination);
  readonly outsideValue = OUTSIDE_MANAGER;
  readonly outsideOption = OUTSIDE_MANAGER_OPTION;
  readonly outsideHint = OUTSIDE_MANAGER_HINT;

  form = this.fb.nonNullable.group(
    {
      competentDepartmentId: [0, Validators.min(1)],
      projectManagerUserId: [0, managerPicked],
      /** اسم المدير حين يُختار «من خارج النظام» */
      externalManagerName: ['', Validators.maxLength(200)],
      orderDate: [localDateInput(), Validators.required],
      studyStartDate: [localDateInput(), Validators.required],
      studyDeadline: ['', Validators.required],
      engineers: this.fb.array<EngineerRow>([]),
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

  private engineerValues = toSignal(this.form.controls.engineers.valueChanges, {
    initialValue: [],
  });
  /** مهندس مكرر في الأمر (الخادم يرفضه) */
  duplicateEngineer = computed(() => {
    const ids = this.engineerValues()
      .map((e) => e.engineerUserId ?? 0)
      .filter(Boolean);
    return new Set(ids).size !== ids.length;
  });

  ngOnInit() {
    const o = this.order();
    if (o) {
      const manager = managerChoice(o.projectManagerUserId, o.externalManagerName);
      this.form.patchValue({
        competentDepartmentId: o.competentDepartmentId,
        projectManagerUserId: manager.userId,
        externalManagerName: manager.name,
        orderDate: dateOnly(o.orderDate),
        studyStartDate: dateOnly(o.studyStartDate),
        studyDeadline: dateOnly(o.studyDeadline),
      });
      o.engineers.forEach((e) =>
        this.form.controls.engineers.push(this.engineerRow(e.engineerUserId, e.disciplineId)),
      );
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
        map((list) => list.filter((d) => d.branchId === branchId)),
        orEmpty(() => this.addMissing('الأقسام (تحتاج «عرض الأقسام»)')),
      )
      .subscribe((list) => this.departments.set(list));
    this.studyLookups
      .employees({ branchId })
      .pipe(orEmpty(() => this.addMissing('موظفو الفرع')))
      .subscribe((list) => {
        this.employees.set(list);
        if (!this.regional()) this.managers.set(list);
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
    }
    this.studyLookups
      .lookup('disciplines', true)
      .pipe(orEmpty(() => this.addMissing('الاختصاصات الهندسية (تحتاج «عرض قوائم الدراسات»)')))
      .subscribe((list) => {
        const kept = (o?.engineers ?? [])
          .filter((e) => !list.some((d) => d.id === e.disciplineId))
          .map((e) => ({ id: e.disciplineId, name: e.disciplineName, isActive: false }));
        this.disciplines.set([
          ...list,
          ...kept.filter((d, i) => kept.findIndex((x) => x.id === d.id) === i),
        ]);
      });
  }

  private addMissing(what: string) {
    this.missing.update((m) => [...m, what]);
  }

  private engineerRow(engineerUserId = 0, disciplineId = 0): EngineerRow {
    return this.fb.nonNullable.group({
      engineerUserId: [engineerUserId, Validators.min(1)],
      disciplineId: [disciplineId, Validators.min(1)],
    });
  }

  addEngineer() {
    if (this.form.controls.engineers.length < 100)
      this.form.controls.engineers.push(this.engineerRow());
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
    if (this.form.invalid || this.duplicateEngineer() || this.saving()) return;
    const v = this.form.getRawValue();
    const o = this.order();
    const manager = managerPayload(v.projectManagerUserId, v.externalManagerName);
    const body: StudyStartOrderInput = {
      diwanTransactionId: this.parent().diwanTransactionId,
      competentDepartmentId: v.competentDepartmentId,
      projectManagerUserId: manager.userId,
      externalManagerName: manager.outsideName,
      orderDate: v.orderDate,
      studyStartDate: v.studyStartDate,
      studyDeadline: v.studyDeadline,
      engineers: v.engineers.map((e) => ({
        engineerUserId: e.engineerUserId,
        disciplineId: e.disciplineId,
      })),
      resources: this.form.controls.resources.controls.map(itemValue),
      rowVersion: o?.rowVersion ?? null,
    };
    const call = o
      ? this.service.update('startOrders', o.id, body)
      : this.service.create('startOrders', body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}
