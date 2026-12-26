import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { orEmpty } from '@core/http/or-empty';
import { localDateInput, qty } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { ActionButton } from '@shared/ui/action-button';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  BUILDING_TYPES,
  RECOMMENDATIONS,
  ResponseBuildingDetail,
  StudyEmployee,
  StudyResponse,
  StudyResponseInput,
} from '../../data-access/studies.models';
import { dateOnly } from '../../utils/document-meta';
import { optional } from '../../utils/form-rows';
import {
  OUTSIDE_MANAGER,
  OUTSIDE_MANAGER_HINT,
  OUTSIDE_MANAGER_OPTION,
  managerChoice,
  managerPayload,
  outsideManagerNeedsName,
} from '../../utils/external-manager';
import { responseMoney, syrianEquivalent } from '../../utils/response-pricing';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

import { DateInput } from '@shared/ui/date-input';
/** التكليف الذي يُكتب له الرد */
export interface ResponseParent {
  assignmentId: number;
  assignmentNumber: string;
  followingDepartmentName: string;
  branchId: number;
}

const MAX_ROWS = 200;
const MAX_BUILDING_AREA = 9_999_999_999.99;
const MAX_REPETITIONS = 1000;
const wholeNumber = (c: AbstractControl<number | null>) =>
  c.value == null || Number.isInteger(c.value) ? null : { wholeNumber: true };
const hasTwoDecimals = (c: AbstractControl<number | null>) =>
  c.value == null || c.value === Number(c.value.toFixed(2)) ? null : { areaPrecision: true };
const validUsdRate = (c: AbstractControl<number | null>) => {
  const rate = c.value;
  return rate == null || (rate > 0 && rate < 1e12 && rate === Number(rate.toFixed(6)))
    ? null
    : { usdRate: true };
};

type BuildingType = (typeof BUILDING_TYPES)[number]['value'];
type PricedBuilding = ResponseBuildingDetail & {
  buildingType: BuildingType;
  unitPrice: number | null;
};
type PricedBuildingGroup = FormGroup<{
  buildingType: FormControl<BuildingType>;
  code: FormControl<string>;
  function: FormControl<string>;
  area: FormControl<number | null>;
  repetitions: FormControl<number | null>;
  unitPrice: FormControl<number | null>;
  note: FormControl<string>;
}>;

/**
 * إشعار الرد — جزء «القسم المتابع» من النموذج الورقي: تاريخ الرد، منسق المشروع المقترح، التوصية،
 * مساحة الموقع العام وملاحظتها، التكلفة المبدئية، والمباني: سطر لكل مبنى (نوعه، رمزه، وظيفته، مساحة الواحد،
 * تكراره، سعر المتر، ملاحظة). مساحة المبنى وكلفته تُحسبان مع التكرار.
 * يُرسل الشكل الموحّد: لكل نوع عدد المباني ومساحتها وتفاصيلها، وبند تكلفة لكل مبنى بالترتيب نفسه
 * (الوصف «النوع — الرمز — الوظيفة»، الوحدة م²، الكمية = مساحة الواحد، والتكرار نفسه). الجدولان يُستبدلان كاملين عند كل حفظ.
 * جزء «التخطيط وإدارة المشاريع» (المدة والكوادر والموارد اللوجستية) له نافذته (StudyResponsePlanningDialog)
 * ويحفظه صاحبه بعد توقيع القسم المتابع.
 */
@Component({
  selector: 'app-study-response-form-dialog',
  imports: [
    DateInput,
    FormActions,
    SearchSelect,
    SelectOption,
    ReactiveFormsModule,
    Modal,
    Alert,
    ActionButton,
  ],
  styleUrls: [
    '../../../../shared/styles/data-tools.scss',
    '../../styles/study-form.scss',
    './response-form-dialog.scss',
  ],
  templateUrl: './response-form-dialog.html',
})
export class StudyResponseFormDialog implements OnInit {
  private service = inject(StudyDocumentsService);
  private lookups = inject(StudyLookupsService);
  private fb = inject(FormBuilder);

  parent = input.required<ResponseParent>();
  /** null = رد جديد */
  response = input<StudyResponse | null>(null);
  saved = output<StudyResponse>();
  closed = output<void>();

  recommendations = RECOMMENDATIONS;
  buildingTypes = BUILDING_TYPES;
  qty = qty;
  maxBuildingArea = MAX_BUILDING_AREA;
  maxPricedBuildings = MAX_ROWS;
  saving = signal(false);
  error = signal('');
  missing = signal<string[]>([]);
  employees = signal<StudyEmployee[]>([]);
  costsInUsd = signal(true);
  costUnit = computed(() => (this.costsInUsd() ? 'دولار' : 'ل.س'));
  /**
   * رد محفوظ لا تقابل بنودُ تكلفته مبانيه واحداً لواحد، أو فيه مبانٍ بلا تفاصيل (بيانات لم تُحوَّل إلى الشكل الموحّد):
   * تظهر المباني المفصّلة بلا سعر ويُنبَّه المستخدم، بدل أن يُحفظ فوقها بصمت.
   */
  incomplete = signal(false);

  readonly outsideValue = OUTSIDE_MANAGER;
  readonly outsideOption = OUTSIDE_MANAGER_OPTION;
  readonly outsideHint = OUTSIDE_MANAGER_HINT;

  form = this.fb.nonNullable.group(
    {
      responseDate: [localDateInput(), Validators.required],
      /** 0 بلا اقتراح، -1 من خارج النظام (اسمه في proposedExternalManagerName) */
      proposedManagerUserId: [0],
      proposedExternalManagerName: ['', Validators.maxLength(200)],
      recommendation: [1, Validators.required],
      siteArea: [null as number | null, Validators.min(0)],
      siteNote: ['', Validators.maxLength(1000)],
      initialCost: [null as number | null, Validators.min(0)],
      usdToSypRate: [null as number | null, validUsdRate],
      pricedBuildings: this.fb.array<PricedBuildingGroup>([]),
    },
    { validators: outsideManagerNeedsName('proposedManagerUserId', 'proposedExternalManagerName') },
  );

  private proposedManager = toSignal(this.form.controls.proposedManagerUserId.valueChanges, {
    initialValue: 0,
  });
  outside = computed(() => this.proposedManager() === OUTSIDE_MANAGER);

  private pricedBuildings = toSignal(this.form.controls.pricedBuildings.valueChanges, {
    initialValue: [],
  });
  private usdRate = toSignal(this.form.controls.usdToSypRate.valueChanges, { initialValue: null });
  costTotal = computed(() =>
    this.pricedBuildings().reduce(
      (sum, b) => sum + (b.area ?? 0) * (b.unitPrice ?? 0) * (b.repetitions ?? 0),
      0,
    ),
  );

  ngOnInit() {
    const r = this.response();
    if (r) {
      this.costsInUsd.set(r.costsInUsd || (r.initialCost == null && !r.costItems.length));
      const manager = managerChoice(r.proposedManagerUserId, r.proposedExternalManagerName);
      this.form.patchValue({
        responseDate: dateOnly(r.responseDate),
        proposedManagerUserId: manager.userId,
        proposedExternalManagerName: manager.name,
        recommendation: r.recommendation,
        siteArea: r.siteArea,
        siteNote: r.siteNote ?? '',
        initialCost: r.initialCost,
        usdToSypRate: r.usdToSypRate ?? null,
      });
      this.loadBuildings(r);
    }

    this.lookups
      .employees({ branchId: this.parent().branchId })
      .pipe(
        orEmpty(() =>
          this.missing.update((m) => [...m, 'موظفو الفرع (لاختيار منسق المشروع المقترح)']),
        ),
      )
      .subscribe((list) => this.employees.set(list));
  }

  /** المباني بترتيب الحفظ (النوع ثم الترتيب)، وسعر كل مبنى من بند التكلفة المقابل له */
  private loadBuildings(r: StudyResponse) {
    const details = BUILDING_TYPES.flatMap((type) =>
      (r.buildings.find((b) => b.buildingType === type.value)?.details ?? []).map((d) => ({
        ...d,
        buildingType: type.value,
      })),
    );
    const priced =
      r.costItems.length === details.length &&
      details.every(
        (d, i) =>
          r.costItems[i].quantity === d.area &&
          (r.costItems[i].repetitions ?? 1) === (d.repetitions ?? 1),
      );
    details.forEach((d, i) =>
      this.addBuilding({
        buildingType: d.buildingType,
        code: d.code,
        function: d.function,
        area: d.area,
        repetitions: d.repetitions,
        note: d.note,
        unitPrice: priced ? r.costItems[i].unitPrice : null,
      }),
    );
    const undetailed = r.buildings.some((b) => b.buildingCount > (b.details?.length ?? 0));
    this.incomplete.set(undetailed || (!priced && r.costItems.length > 0));
  }

  private buildingDetail(detail?: ResponseBuildingDetail) {
    return this.fb.nonNullable.group({
      code: [
        detail?.code ?? '',
        [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)],
      ],
      function: [
        detail?.function ?? '',
        [Validators.required, Validators.pattern(/\S/), Validators.maxLength(200)],
      ],
      area: [
        detail?.area ?? null,
        [
          Validators.required,
          Validators.min(0.01),
          Validators.max(MAX_BUILDING_AREA),
          hasTwoDecimals,
        ],
      ],
    });
  }

  addBuilding(building?: PricedBuilding) {
    const rows = this.form.controls.pricedBuildings;
    if (rows.length >= MAX_ROWS) return;
    const { code, function: buildingFunction, area } = this.buildingDetail(building).controls;
    rows.push(
      this.fb.nonNullable.group({
        buildingType: [building?.buildingType ?? BUILDING_TYPES[0].value],
        code,
        function: buildingFunction,
        area,
        repetitions: [
          (building?.repetitions ?? 1) as number | null,
          [Validators.required, Validators.min(1), Validators.max(MAX_REPETITIONS), wholeNumber],
        ],
        unitPrice: [building?.unitPrice ?? null, [Validators.required, Validators.min(0)]],
        note: [building?.note ?? '', Validators.maxLength(500)],
      }),
    );
  }

  /** rows = أسطر التفاصيل، count = عدد المباني مع التكرار، area = المساحة كاملة */
  buildingSummary(type: BuildingType) {
    const rows = this.pricedBuildings().filter((row) => row.buildingType === type);
    const count = rows.reduce((sum, row) => sum + (row.repetitions ?? 0), 0);
    const area =
      rows.reduce(
        (sum, row) => sum + Math.round((row.area ?? 0) * 100) * (row.repetitions ?? 0),
        0,
      ) / 100;
    return { rows: rows.length, count, area };
  }

  buildingArea(row: PricedBuildingGroup) {
    const { area, repetitions } = row.getRawValue();
    return (area ?? 0) * (repetitions ?? 0);
  }

  buildingCost(row: PricedBuildingGroup) {
    const { area, unitPrice, repetitions } = row.getRawValue();
    return (area ?? 0) * (unitPrice ?? 0) * (repetitions ?? 0);
  }

  private buildingDescription(
    building: Pick<PricedBuilding, 'buildingType' | 'code' | 'function'>,
  ) {
    const type =
      BUILDING_TYPES.find((option) => option.value === building.buildingType)?.label ?? '';
    return `${type} — ${building.code.trim()} — ${building.function.trim()}`;
  }

  buildingLimitsExceeded() {
    return BUILDING_TYPES.some((type) => this.buildingSummary(type.value).area > MAX_BUILDING_AREA);
  }

  remove(array: FormArray, index: number) {
    array.removeAt(index);
    array.markAsDirty();
  }
  costMoney(value: number) {
    return responseMoney(value, this.costsInUsd());
  }

  equivalent(value: number | null) {
    return this.costsInUsd() && this.form.controls.usdToSypRate.valid
      ? syrianEquivalent(value, this.usdRate())
      : '';
  }

  /** رد مسعّر بالليرة: الانتقال إلى الدولار يفرغ المبالغ القديمة ليُعاد إدخالها (لا تحويل بسعر مفترض) */
  enableUsdPricing() {
    const { initialCost, pricedBuildings } = this.form.controls;
    if (initialCost.value != null) initialCost.addValidators(Validators.required);
    initialCost.setValue(null);
    for (const row of pricedBuildings.controls) row.controls.unitPrice.setValue(null);
    this.costsInUsd.set(true);
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.buildingLimitsExceeded() || this.saving()) return;
    const v = this.form.getRawValue();
    const r = this.response();
    const pricedBuildings = BUILDING_TYPES.flatMap((type) =>
      v.pricedBuildings.filter((row) => row.buildingType === type.value),
    );
    const manager = managerPayload(v.proposedManagerUserId, v.proposedExternalManagerName);
    const body: StudyResponseInput = {
      assignmentId: this.parent().assignmentId,
      responseDate: v.responseDate,
      proposedManagerUserId: manager.userId,
      proposedExternalManagerName: manager.outsideName,
      recommendation: v.recommendation,
      siteArea: v.siteArea,
      siteNote: optional(v.siteNote),
      initialCost: v.initialCost,
      costsInUsd: this.costsInUsd(),
      usdToSypRate: this.costsInUsd() ? v.usdToSypRate : null,
      buildings: BUILDING_TYPES.flatMap((type) => {
        const details = pricedBuildings
          .filter((row) => row.buildingType === type.value)
          .map((row) => ({
            code: row.code.trim(),
            function: row.function.trim(),
            area: row.area!,
            repetitions: row.repetitions!,
            note: optional(row.note),
          }));
        const { rows, area } = this.buildingSummary(type.value);
        return rows
          ? [{ buildingType: type.value, buildingCount: rows, buildingsArea: area, details }]
          : [];
      }),
      costItems: pricedBuildings.map((row) => ({
        description: this.buildingDescription(row),
        unit: 'م²',
        quantity: row.area!,
        unitPrice: row.unitPrice!,
        repetitions: row.repetitions!,
      })),
      rowVersion: r?.rowVersion ?? null,
    };
    const call = r
      ? this.service.update('responses', r.id, body)
      : this.service.create('responses', body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }
}
