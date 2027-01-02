import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map, merge } from 'rxjs';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { SupervisionTermsFields } from '../../components/common/terms-fields';
import { BoqItemsPicker } from '../../components/contracts/boq-items-picker';
import { CriteriaFields } from '../../components/tenders/criteria-fields';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import { SupervisionTendersService } from '../../data-access/supervision-tenders.service';
import {
  SupervisionBoqItem,
  SupervisionProject,
  SupervisionTender,
  SupervisionTenderCriterion,
  SupervisionTenderCriterionInput,
  SupervisionTenderDefaults,
  SupervisionTenderInput,
  TenderPath,
  TenderPhase,
} from '../../data-access/supervision.models';
import { PagedRows } from '../../utils/paged-rows';
import { formReady } from '../../utils/reveal-invalid';
import { isProjectOpen } from '../../utils/document-kinds';
import { projectLabel, QuantityPipe } from '../../utils/supervision-format';
import { CriterionForm, criterionForm, tenderForm, tenderItemForm } from '../../utils/tender-form';
import { hasDocuments, hasTechnical } from '../../utils/tender-steps';
import { termsValue } from '../../utils/terms-form';

const PATH_HINTS: Record<number, string> = {
  [TenderPath.Direct]:
    'عرض أسعار من مقاول أو أكثر بلا مغلف وثائق، ثم الترسية. يلزمه مبرر مكتوب قبل اعتماده.',
  [TenderPath.Public]: 'مغلف وثائق تُقيَّم أولاً، ثم المغلف المالي، والترتيب بالأقل سعراً.',
  [TenderPath.MultiStage]:
    'وثائق، ثم عرض فني، ثم مالي. والترتيب بنتيجة موزونة بين العلامة الفنية والسعر.',
};

/**
 * طلب تعاقد جديد (?project=) أو تعديل مسودة: ما يُطلب ومساره، والاعتماد المالي، والبنود، ومعايير التقييم، والشروط.
 * ما لم يمسّه المستخدم يبدأ من إعدادات فرع المشروع لهذا المسار. وتُحفظ المسودة ناقصة، وصفحتها تقول ما ينقصها للاعتماد.
 */
@Component({
  selector: 'app-tender-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    EmptyState,
    Icon,
    PageForm,
    PageHeader,
    Pager,
    SearchSelect,
    SelectOption,
    QuantityPipe,
    BoqItemsPicker,
    CriteriaFields,
    SupervisionTermsFields,
  ],
  templateUrl: './tender-form-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../styles/pill-choices.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    form { display: grid; gap: 20px; }
    .item { grid-template-columns: minmax(0, 4fr) minmax(0, 1fr) auto; }
    .fixed { display: grid; gap: 2px; align-content: center; overflow-wrap: anywhere; }
    .fixed .hint { margin: 0; }
    @media (max-width: 700px) {
      .item { grid-template-columns: minmax(0, 1fr) auto; }
      .item .fixed { grid-column: 1 / -1; }
    }
  `,
  ],
})
export class TenderFormPage {
  private service = inject(SupervisionTendersService);
  private projects = inject(SupervisionProjectsService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private lookups = inject(SupervisionLookupsService);
  private latest = latestRequest();

  can = inject(SupervisionAccess).can;
  currencies = this.lookups.enum('currency');
  paths = this.lookups.enum('tenderPath');
  pathHints = PATH_HINTS;
  /** 0 = طلب جديد */
  id = Number(this.route.snapshot.paramMap.get('id')) || 0;
  private fromProject = Number(this.route.snapshot.queryParamMap.get('project')) || 0;
  tender = signal<SupervisionTender | null>(null);
  project = signal<SupervisionProject | null>(null);
  defaults = signal<SupervisionTenderDefaults | null>(null);

  form = tenderForm();
  items = new PagedRows(this.form.controls.items);

  loading = signal(false);
  loadError = signal('');
  defaultsLoading = signal(false);
  defaultsError = signal('');
  saving = signal(false);
  error = signal('');
  picking = signal(false);

  path = toSignal(this.form.controls.path.valueChanges, {
    initialValue: this.form.controls.path.value,
  });
  documented = computed(() => hasDocuments(this.path()));
  technical = computed(() => hasTechnical(this.path()));
  /** المعايير الجاهزة تُضاف إلى الوثائق وحدها */
  optional = computed(() => this.defaults()?.optionalCriteria ?? []);
  linkedIds = computed(() => new Set(this.items.all().map((g) => g.controls.item.value.boqItemId)));
  backLink = computed(() =>
    this.id
      ? ['/supervision/tenders', this.id]
      : this.fromProject
        ? ['/supervision/projects', this.fromProject]
        : ['/supervision/tenders'],
  );

  projectLabel = projectLabel;
  findProjects = (term: string) =>
    this.projects.options(term || null).pipe(
      map((items) =>
        items.map((p) => ({
          value: p.id,
          label: projectLabel(p),
          disabled: !isProjectOpen(p.status),
          hint: isProjectOpen(p.status) ? null : `المشروع ${p.statusName}`,
        })),
      ),
    );

  constructor() {
    const c = this.form.controls;
    this.followPath(c.path.value);
    merge(
      c.projectId.valueChanges.pipe(map(() => true)),
      c.path.valueChanges.pipe(map(() => false)),
    )
      .pipe(takeUntilDestroyed())
      .subscribe((projectChanged) => {
        if (projectChanged) {
          // بنود المشروع السابق من جدوله هو
          if (this.items.count()) this.items.replace([]);
          this.loadProject();
        } else this.followPath(c.path.value);
        this.loadDefaults();
      });
    if (this.id) this.load();
    else if (this.fromProject) c.projectId.setValue(this.fromProject);
  }

  load() {
    trackRequest(this.service.get(this.id), this.loading, this.loadError, (tender) => {
      if (!tender.canEdit) {
        this.toast.info(`العملية ${tender.statusName}، فلا يُعدَّل طلبها.`);
        this.router.navigate(['/supervision/tenders', tender.id]);
        return;
      }
      this.fill(tender);
    });
  }

  shown(control: AbstractControl) {
    return control.touched && control.invalid;
  }

  addFromBoq(picked: SupervisionBoqItem[]) {
    this.picking.set(false);
    this.items.append(
      ...picked.map((i) => {
        const left = Math.round((i.quantity - i.contractedQuantity) * 1000) / 1000;
        return tenderItemForm({
          boqItemId: i.id,
          boqVersion: null,
          code: i.code,
          description: i.description,
          unit: i.unit,
          // تُعاقد عليه كله: الكمية يكتبها المستخدم إن قصد طرحه من جديد
          quantity: left > 0 ? left : null,
          boqQuantity: i.quantity,
        });
      }),
    );
  }

  save() {
    if (this.saving()) return;
    this.error.set('');
    const { items, ...rest } = this.form.controls;
    if (Object.values(rest).some((control) => control.invalid)) {
      formReady(this.form, this.host);
      return;
    }
    if (items.invalid) {
      const bad = this.items.openInvalid(() => formReady(this.form, this.host));
      this.error.set(`راجع كمية البند ${bad} قبل الحفظ`);
      return;
    }
    const call = this.id
      ? this.service.update(this.id, this.body())
      : this.service.create(this.body());
    trackRequest(call, this.saving, this.error, (saved) => {
      this.form.markAsPristine();
      this.toast.success(this.id ? 'حُفظ طلب التعاقد' : `أُنشئ طلب التعاقد ${saved.number}`, 'save');
      this.router.navigate(['/supervision/tenders', saved.id]);
    });
  }

  private body(): SupervisionTenderInput {
    const v = this.form.getRawValue();
    const text = (value: string) => value.trim() || null;
    const [documented, technical] = [hasDocuments(v.path), hasTechnical(v.path)];
    const criteria = (rows: typeof v.documents, phase: number): SupervisionTenderCriterionInput[] =>
      rows.map((r) => ({
        phase,
        title: r.title.trim(),
        maxScore: r.maxScore!,
        isMandatory: r.isMandatory,
      }));
    return {
      projectId: v.projectId,
      title: v.title.trim(),
      path: v.path,
      requestingParty: v.requestingParty.trim(),
      justification: text(v.justification),
      budgetLine: text(v.budgetLine),
      reservationNumber: text(v.reservationNumber),
      reservedAmount: v.reservedAmount,
      currency: v.currency,
      ...(this.can().viewPrices ? { estimatedValue: v.estimatedValue } : {}),
      maxDurationDays: v.maxDurationDays!,
      initialGuaranteeAmount: v.initialGuaranteeAmount!,
      offerValidityDays: v.offerValidityDays,
      terms: termsValue(this.form.controls.terms),
      paymentTerms: text(v.paymentTerms),
      scope: text(v.scope),
      inquiryContact: text(v.inquiryContact),
      docsPassScore: documented ? v.docsPassScore : null,
      technicalPassScore: technical ? v.technicalPassScore : null,
      technicalWeightPercent: technical ? v.technicalWeightPercent : null,
      items: v.items.map((i) => ({ boqItemId: i.item.boqItemId, quantity: i.quantity! })),
      criteria: [
        ...(documented ? criteria(v.documents, TenderPhase.Documents) : []),
        ...(technical ? criteria(v.technical, TenderPhase.Technical) : []),
      ],
      rowVersion: this.tender()?.rowVersion ?? null,
    };
  }

  private fill(t: SupervisionTender) {
    this.tender.set(t);
    const c = this.form.controls;
    c.projectId.setValue(t.projectId, { emitEvent: false });
    this.form.patchValue({
      path: t.path,
      title: t.title,
      requestingParty: t.requestingParty,
      justification: t.justification ?? '',
      maxDurationDays: t.maxDurationDays,
      currency: t.currency,
      estimatedValue: t.estimatedValue,
      budgetLine: t.budgetLine ?? '',
      reservationNumber: t.reservationNumber ?? '',
      reservedAmount: t.reservedAmount,
      initialGuaranteeAmount: t.initialGuaranteeAmount,
      offerValidityDays: t.offerValidityDays,
      paymentTerms: t.paymentTerms ?? '',
      scope: t.scope ?? '',
      inquiryContact: t.inquiryContact ?? '',
      docsPassScore: hasDocuments(t.path) ? t.docsPassScore : null,
      technicalPassScore: t.technicalPassScore,
      technicalWeightPercent: t.technicalWeightPercent,
      terms: t.terms,
    });
    const phase = (n: number) => t.criteria.filter((x) => x.phase === n);
    this.fillCriteria(c.documents, phase(TenderPhase.Documents));
    this.fillCriteria(c.technical, phase(TenderPhase.Technical));
    this.items.replace(t.items.map((i) => tenderItemForm(i)));
    this.form.markAsPristine();
    this.loadProject();
  }

  /** ما ليس في المسار لا يُطلب ولا يُرسل، ويبقى ما كُتب فيه إن عاد المستخدم إلى مساره */
  private followPath(path: number) {
    const c = this.form.controls;
    const use = (on: boolean, controls: AbstractControl[]) => {
      for (const control of controls)
        if (on) control.enable({ emitEvent: false });
        else control.disable({ emitEvent: false });
    };
    use(hasDocuments(path), [c.docsPassScore, c.documents]);
    use(hasTechnical(path), [c.technicalPassScore, c.technicalWeightPercent, c.technical]);
  }

  private loadProject() {
    this.project.set(null);
    const id = this.form.controls.projectId.value;
    // بلا صلاحية المشاريع: يُحفظ الطلب ببنوده الحالية، ولا يُضاف إليها من الجدول
    if (id)
      this.projects.get(id).subscribe({
        next: (p) => this.project.set(p),
        error: () => this.project.set(null),
      });
  }

  loadDefaults() {
    const { projectId, path } = this.form.getRawValue();
    if (!projectId) return;
    this.latest(
      this.service.defaults(projectId, path),
      this.defaultsLoading,
      this.defaultsError,
      (d) => this.applyDefaults(d),
    );
  }

  /** القيم المبدئية لما لم يُكتب بعد: كل النموذج في الطلب الجديد، ومرحلة أضافها تغيير المسار في المحفوظ */
  private applyDefaults(d: SupervisionTenderDefaults) {
    this.defaults.set(d);
    const c = this.form.controls;
    const saved = this.tender();
    const start = <T>(control: AbstractControl<T>, value: T) => {
      if (control.pristine) control.reset(value);
    };
    if (!saved) {
      start(c.offerValidityDays, d.offerValidityDays);
      if (c.terms.pristine) c.terms.reset(d.terms);
    }
    const criteria = (phase: number) => d.criteria.filter((x) => x.phase === phase);
    if (hasDocuments(c.path.value) && !(saved && hasDocuments(saved.path))) {
      start(c.docsPassScore, d.docsPassScore);
      if (c.documents.pristine) this.fillCriteria(c.documents, criteria(TenderPhase.Documents));
    }
    if (hasTechnical(c.path.value) && !(saved && hasTechnical(saved.path))) {
      start(c.technicalPassScore, d.technicalPassScore);
      start(c.technicalWeightPercent, d.technicalWeightPercent);
      if (c.technical.pristine) this.fillCriteria(c.technical, criteria(TenderPhase.Technical));
    }
  }

  private fillCriteria(array: FormArray<CriterionForm>, rows: SupervisionTenderCriterion[]) {
    array.clear({ emitEvent: false });
    for (const row of rows) array.push(criterionForm(row), { emitEvent: false });
    array.updateValueAndValidity();
  }
}
