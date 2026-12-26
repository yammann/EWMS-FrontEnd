import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppPermission } from '@core/constants/access';
import { orEmpty } from '@core/http/or-empty';
import { AuthService } from '@core/services/auth.service';
import { localDateInput } from '@core/utils/format';
import { Alert } from '@shared/ui/alert';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { trackRequest } from '@shared/ui/track-request';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import {
  BasisOption,
  DRAWING_KINDS,
  DrawingKind,
  ProjectDepartment,
  StudyDrawing,
  StudyDrawingInput,
  StudyProject,
  StudyTrack,
} from '../../data-access/studies.models';
import { dateOnly } from '../../utils/document-meta';
import { optional } from '../../utils/form-rows';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';

import { DateInput } from '@shared/ui/date-input';
/**
 * مخطط في المشروع (معماري، إنشائي، كهرباء وميكانيك، تصميم داخلي، تقني): الاسم والرقم والتاريخ والوصف.
 * غير المعماري «مبني على» نسخة معمارية معتمدة من المشروع. لا خانة حالة (2026-12-10): الإرسال للمراجعة بزر
 * «إرسال للمراجعة» في صفحة المخطط، وتعديل المرفوض يعيده قيد الإعداد؛ الاعتماد بالمراجعة أو CDA. من يتصفح المؤسسة يختار القسم المُصدِر، وغيره يصدر المخطط باسم قسمه.
 * مشروع الفرع الجغرافي (2026-12-05): القسم المُصدِر قسم التنسيق والارتباط وحده، والمخطط يُسجَّل معتمداً كما ورد،
 * فلا خانة حالة (الخادم يهمل الحالة المرسلة)، ومن يتصفح المؤسسة يختار من أقسام التنسيق والارتباط فقط.
 */
@Component({
  selector: 'app-study-drawing-form-dialog',
  imports: [DateInput, SearchSelect, SelectOption, ReactiveFormsModule, Modal, Alert, FormActions],
  styleUrls: ['../../../../shared/styles/data-tools.scss', '../../styles/study-form.scss'],
  template: `
    <app-modal [heading]="drawing() ? 'تعديل المخطط' : 'مخطط جديد'" [subheading]="project().code" [busy]="saving()" (closed)="closed.emit()">
      <form [formGroup]="form" (ngSubmit)="save()">
        <div class="modal-body form-stack">
          <app-alert [message]="error()" />
          @if (regional()) {
            <p class="hint">مشروع فرع جغرافي: يرفع قسم التنسيق والارتباط المخطط كما ورد من فرع الدراسات{{ project().studyBranchName ? ' ' + project().studyBranchName : '' }}، فيُسجَّل معتمداً بلا مراجعة ولا اعتماد مخططات (CDA).</p>
          }
          <div class="form-grid-2">
            <label class="form-field"><span class="form-label">نوع المخطط</span>
              <app-select formControlName="kind">@for (k of kinds; track k.value) { <option [ngValue]="k.value">{{ k.label }}</option> }</app-select></label>
            <label class="form-field"><span class="form-label">رقم المخطط</span><input autocomplete="off" formControlName="drawingNumber" maxlength="50" dir="ltr">
              @if (form.controls.drawingNumber.touched && form.controls.drawingNumber.invalid) { <small class="form-error">رقم المخطط مطلوب</small> }</label>
            <label class="form-field full"><span class="form-label">اسم المخطط</span><input autocomplete="off" formControlName="name" maxlength="200">
              @if (form.controls.name.touched && form.controls.name.invalid) { <small class="form-error">اسم المخطط مطلوب</small> }</label>
            <label class="form-field"><span class="form-label">تاريخ المخطط</span><app-date-input formControlName="drawingDate" /></label>
            @if (orgWide() && !drawing()) {
              <label class="form-field"><span class="form-label">القسم المُصدِر</span>
                <app-select formControlName="departmentId">
                  @if (!coordinationOnly()) { <option [ngValue]="0">— قسمي —</option> }
                  @for (d of issuers(); track d.departmentId) { <option [ngValue]="d.departmentId">{{ d.departmentName }}</option> }
                </app-select></label>
            }
            @if (!isArchitectural()) {
              <label class="form-field full"><span class="form-label">مبني على النسخة المعمارية المعتمدة</span>
                <app-select formControlName="basedOnVersionId">
                  <option [ngValue]="0" disabled>اختر…</option>
                  @for (b of basis(); track b.id) { <option [ngValue]="b.id">{{ b.label }}</option> }
                </app-select>
                @if (!basis().length) {
                  <small class="hint">{{ regional() ? 'لا نسخة معمارية بعد: ارفع نسخة للمخطط المعماري أولاً (تُسجَّل معتمدة كما وردت).' : 'لا نسخة معمارية معتمدة بعد: تُعتمد النسخة بإصدار CDA لها.' }}</small>
                }</label>
            }
            <label class="form-field full"><span class="form-label">الوصف <small class="hint">(اختياري)</small></span><textarea formControlName="description" rows="3" maxlength="2000"></textarea></label>
          </div>
        </div>
        <app-form-actions [busy]="saving()" [disabled]="form.invalid || (!isArchitectural() && !form.controls.basedOnVersionId.value)" label="حفظ" busyLabel="جارٍ الحفظ…" (dismissed)="closed.emit()" />
      </form>
    </app-modal>
  `,
})
export class StudyDrawingFormDialog implements OnInit {
  private service = inject(StudyDrawingsService);
  private lookups = inject(StudyLookupsService);
  private fb = inject(FormBuilder);
  private auth = inject(AuthService);

  project = input.required<StudyProject>();
  /** null = مخطط جديد */
  drawing = input<StudyDrawing | null>(null);
  /** النسخ المعمارية المعتمدة في المشروع */
  basis = input<BasisOption[]>([]);
  saved = output<StudyDrawing>();
  closed = output<void>();

  kinds = DRAWING_KINDS;
  saving = signal(false);
  error = signal('');
  orgWide = computed(() => this.auth.hasPermission(AppPermission.ViewOrganizationDashboard));
  regional = computed(() => this.project().track === StudyTrack.Coordination);
  /** الأقسام التي يُختار منها القسم المُصدِر: المشاركة في المشروع، وفي الفرع الجغرافي أقسام التنسيق والارتباط منها */
  issuers = signal<Pick<ProjectDepartment, 'departmentId' | 'departmentName'>[]>([]);
  /** عُرفت أقسام التنسيق والارتباط فلا خيار «قسمي» (الخادم يرفض غيرها) */
  coordinationOnly = signal(false);

  form = this.fb.nonNullable.group({
    kind: [1 as DrawingKind],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    drawingNumber: ['', [Validators.required, Validators.maxLength(50)]],
    drawingDate: [localDateInput(), Validators.required],
    description: [''],
    departmentId: [0],
    basedOnVersionId: [0],
  });

  private values = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  isArchitectural = computed(() => (this.values().kind ?? 1) === 1);

  ngOnInit() {
    const d = this.drawing();
    this.issuers.set(this.project().departments);
    if (!d && this.orgWide() && this.regional()) this.limitToCoordination();
    if (!d) return;
    this.form.patchValue({
      kind: d.kind,
      name: d.name,
      drawingNumber: d.drawingNumber,
      drawingDate: dateOnly(d.drawingDate),
      description: d.description ?? '',
      basedOnVersionId: d.basedOnVersionId ?? 0,
    });
    this.form.controls.kind.disable();
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const v = this.form.getRawValue();
    const d = this.drawing();
    if (v.kind !== 1 && !v.basedOnVersionId) return;
    const body: StudyDrawingInput = {
      projectId: this.project().id,
      kind: v.kind,
      name: v.name.trim(),
      drawingNumber: v.drawingNumber.trim(),
      drawingDate: v.drawingDate,
      description: optional(v.description),
      basedOnVersionId: v.kind === 1 ? null : v.basedOnVersionId,
      // لا خانة حالة: تعديل المرفوض يعيده قيد الإعداد، وغيره يبقى على حالته (الإرسال للمراجعة بزر صفحة المخطط)
      ...(d
        ? {
            ...(!this.regional() && d.status === 4 ? { status: 1 as const } : {}),
            rowVersion: d.rowVersion,
          }
        : { departmentId: v.departmentId || null }),
    };
    const call = d ? this.service.update(d.id, body) : this.service.create(body);
    trackRequest(call, this.saving, this.error, (saved) => this.saved.emit(saved));
  }

  /**
   * الفرع الجغرافي لمن يتصفح المؤسسة: أقسام رؤساء التنسيق والارتباط في فرع المشروع (بالرقم) من الأقسام المشاركة،
   * ويُختار القسم إن كان وحيداً. تعذّر التحميل أو لا رئيس = كل الأقسام، والخادم يرفض غير التنسيق والارتباط برسالة تشرح السبب.
   */
  private limitToCoordination() {
    this.lookups
      .coordinationHeads(this.project().branchId)
      .pipe(orEmpty(() => undefined))
      .subscribe((heads) => {
        const ids = new Set(
          heads.map((h) => h.departmentId).filter((id): id is number => id != null),
        );
        const coordination = this.project().departments.filter((d) => ids.has(d.departmentId));
        if (!coordination.length) return;
        this.issuers.set(coordination);
        this.coordinationOnly.set(true);
        const issuer = this.form.controls.departmentId;
        if (!coordination.some((d) => d.departmentId === issuer.value))
          issuer.setValue(coordination[0].departmentId);
      });
  }
}
