import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { orEmpty } from '@core/http/or-empty';
import { integer } from '@core/utils/validators';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Icon } from '@shared/ui/icon';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDocumentsService } from '../../data-access/study-documents.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  StudyLookup,
  StudyResponse,
  StudyResponsePlanningInput,
} from '../../data-access/studies.models';
import { ItemRow, itemRow, itemValue } from '../../utils/form-rows';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

const MAX_ROWS = 200;
type StaffRow = FormGroup<{ disciplineId: FormControl<number>; staffCount: FormControl<number> }>;

/**
 * جزء «التخطيط وإدارة المشاريع» من إشعار الرد: تقدير المدة، الكوادر الهندسية المقترحة، والموارد اللوجستية.
 * يحفظه من يملك EditStudyResponsePlanning بعد توقيع القسم المتابع وقبل توقيع التخطيط (علم canEditPlanningPart)،
 * ولا يمسّ جزء القسم المتابع. الجداول تُرسل كاملة وتُستبدل. الحفظ يقبل جزءاً ناقصاً، أما التوقيع فيشترط المدة واختصاصاً
 * واحداً على الأقل في الكوادر (الخادم StudyResponseParts)، إلا مع التوصية «غير متاح». الموارد اللوجستية اختيارية.
 */
@Component({
  selector: 'app-study-response-planning-dialog',
  imports: [SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions, Icon],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  templateUrl: './response-planning-dialog.html',
})
export class StudyResponsePlanningDialog implements OnInit {
  private service = inject(StudyDocumentsService);
  private lookups = inject(StudyLookupsService);
  private fb = inject(FormBuilder);

  response = input.required<StudyResponse>();
  saved = output<StudyResponse>();
  closed = output<void>();

  saving = signal(false);
  error = signal('');
  missing = signal('');
  disciplines = signal<StudyLookup[]>([]);
  /** المدة والكوادر مطلوبة قبل التوقيع، إلا مع التوصية «غير متاح» (3) */
  required = computed(() => this.response().recommendation !== 3);

  form = this.fb.nonNullable.group({
    requiredDays: [null as number | null, [Validators.min(1), Validators.max(3650), integer]],
    staffEstimates: this.fb.array<StaffRow>([]),
    logisticItems: this.fb.array<ItemRow>([]),
  });

  private staffValues = toSignal(this.form.controls.staffEstimates.valueChanges, {
    initialValue: [],
  });
  /** اختصاص مكرر في الكوادر (الخادم يرفضه) */
  duplicateStaff = computed(() => {
    const ids = this.staffValues()
      .map((s) => s.disciplineId ?? 0)
      .filter(Boolean);
    return new Set(ids).size !== ids.length;
  });

  ngOnInit() {
    const r = this.response();
    this.form.patchValue({ requiredDays: r.requiredDays });
    r.staffEstimates.forEach((s) =>
      this.form.controls.staffEstimates.push(this.staffRow(s.disciplineId, s.staffCount)),
    );
    r.logisticItems.forEach((i) => this.form.controls.logisticItems.push(itemRow(this.fb, i)));

    this.lookups
      .lookup('disciplines', true)
      .pipe(
        orEmpty(() =>
          this.missing.set('لم تُحمَّل الاختصاصات الهندسية (تحتاج «عرض قوائم الدراسات»).'),
        ),
      )
      .subscribe((list) => {
        // اختصاص عُطّل بعد حفظ الرد يبقى ظاهراً في سطره
        const kept = r.staffEstimates
          .filter((s) => !list.some((d) => d.id === s.disciplineId))
          .map((s) => ({ id: s.disciplineId, name: s.disciplineName, isActive: false }));
        this.disciplines.set([...list, ...kept]);
      });
  }

  private staffRow(disciplineId = 0, staffCount = 1): StaffRow {
    return this.fb.nonNullable.group({
      disciplineId: [disciplineId, Validators.min(1)],
      staffCount: [
        staffCount,
        [Validators.required, Validators.min(0), Validators.max(1000), integer],
      ],
    });
  }

  addStaff() {
    this.form.controls.staffEstimates.push(this.staffRow());
  }
  addLogistic() {
    if (this.form.controls.logisticItems.length < MAX_ROWS)
      this.form.controls.logisticItems.push(itemRow(this.fb));
  }
  remove(array: FormArray, index: number) {
    array.removeAt(index);
    array.markAsDirty();
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.duplicateStaff() || this.saving()) return;
    const v = this.form.getRawValue();
    const body: StudyResponsePlanningInput = {
      requiredDays: v.requiredDays,
      staffEstimates: v.staffEstimates.map((s) => ({
        disciplineId: s.disciplineId,
        staffCount: s.staffCount,
      })),
      logisticItems: this.form.controls.logisticItems.controls.map(itemValue),
      rowVersion: this.response().rowVersion,
    };
    trackRequest(
      this.service.updateResponsePlanning(this.response().id, body),
      this.saving,
      this.error,
      (saved) => this.saved.emit(saved),
    );
  }
}
