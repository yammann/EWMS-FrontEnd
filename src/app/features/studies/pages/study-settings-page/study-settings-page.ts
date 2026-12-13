import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { Pagination } from '@core/utils/pagination';
import { Alert } from '@shared/ui/alert';
import { CrudPage } from '@shared/ui/crud-page';
import { EmptyState } from '@shared/ui/empty-state';
import { FormActions } from '@shared/ui/form-actions';
import { Modal } from '@shared/ui/modal';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { RowActions } from '@shared/ui/row-actions';
import { StudyBranchesPanel } from '../../components/settings/study-branches-panel';
import { StudySubBeneficiariesPanel } from '../../components/settings/study-sub-beneficiaries-panel';
import { StudyAccess } from '../../data-access/study-access';
import {
  StudyLookupsService,
  StudySimpleLookupKind,
} from '../../data-access/study-lookups.service';
import { StudyLookup, StudyLookupInput } from '../../data-access/studies.models';

type SettingsKind = 'studyBranches' | StudySimpleLookupKind | 'subBeneficiaries';
/** تبويبات لها مكوّنها (جدول ونموذج مختلفان) */
const PANEL_KINDS: SettingsKind[] = ['studyBranches', 'subBeneficiaries'];

/**
 * أنواع المراحل حُذفت (2026-12-01): المشروع يُنشأ بمراحل مستنداته فقط، ومراحل العمل يضيفها القسم باسم يكتبه.
 * رابط قديم بـ ?tab=stageTypes يفتح التبويب الأول.
 */
const KINDS: Record<SettingsKind, { label: string; single: string; hint: string }> = {
  studyBranches: { label: 'أفرع الدراسات', single: 'فرع دراسة', hint: '' },
  attachmentTypes: {
    label: 'أنواع المرفقات',
    single: 'نوع مرفق',
    hint: 'يُختار نوع لكل ملف يُرفع على مستندات الدراسة ومشاريعها ومخططاتها.',
  },
  disciplines: {
    label: 'الاختصاصات الهندسية',
    single: 'اختصاص',
    hint: 'تُستعمل في تقدير الكادر في الرد، وفي مهندسي أمر البدء.',
  },
  beneficiaries: {
    label: 'الجهات المستفيدة',
    single: 'جهة مستفيدة',
    hint: 'لكل جهة رمز مطلوب وفريد يُملأ تلقائياً في الطلب. أكمل رموز الجهات القديمة لتظهر في قائمة الاختيار. تعطيل جهة أو تعديل اسمها لا يغيّر بيانات الطلبات السابقة. الجهة التي لها جهات فرعية لا تُحذف.',
  },
  subBeneficiaries: { label: 'الجهات الفرعية', single: 'جهة فرعية', hint: '' },
};
const KIND_KEYS = Object.keys(KINDS) as SettingsKind[];

/**
 * إعدادات فرع الدراسات: أفرع الدراسات وأنواع المرفقات والاختصاصات الهندسية والجهات المستفيدة.
 * المستخدَم لا يُحذف (يرفضه الخادم برسالة) بل يُعطَّل: يبقى في السجلات القديمة ويختفي من النماذج الجديدة.
 */
@Component({
  selector: 'app-study-settings-page',
  imports: [
    ReactiveFormsModule,
    PageHeader,
    Alert,
    EmptyState,
    Modal,
    FormActions,
    Pager,
    RowActions,
    StudyBranchesPanel,
    StudySubBeneficiariesPanel,
  ],
  templateUrl: './study-settings-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [
    `
    .segmented { justify-self: start; flex-wrap: wrap; }
    .check { display: flex; align-items: flex-start; gap: 10px; cursor: pointer; }
    .check input { margin-top: 3px; }
    .check span { display: grid; gap: 2px; }
  `,
  ],
})
export class StudySettingsPage {
  private service = inject(StudyLookupsService);
  private router = inject(Router);

  can = inject(StudyAccess).can;
  kinds = KIND_KEYS;
  meta = KINDS;
  /** أفرع الدراسات والجهات الفرعية لكلٍّ مكوّنه (جدول ونموذج مختلفان) */
  isBranches = computed(() => this.kind() === 'studyBranches');
  isPanel = computed(() => PANEL_KINDS.includes(this.kind()));

  kind = signal<SettingsKind>('studyBranches');
  current = computed(() => KINDS[this.kind()]);
  isBeneficiary = computed(() => this.kind() === 'beneficiaries');
  nameMaxLength = computed(() => (this.kind() === 'beneficiaries' ? 200 : 100));

  form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    code: [''],
    isActive: [true],
  });

  crud = new CrudPage<StudyLookup, StudyLookupInput>({
    live: 'studies',
    // التبويب من الرابط: التحميل يبدأ عند قراءة ?tab=
    immediate: false,
    load: () => (this.isPanel() ? of([]) : this.service.lookup(this.simpleKind())),
    create: (body) => this.service.createLookup(this.simpleKind(), body),
    update: (id, body) => this.service.updateLookup(this.simpleKind(), id, body),
    remove: (item) => this.service.deleteLookup(this.simpleKind(), item.id),
    can: {
      create: () => this.can().createLookup,
      edit: () => this.can().editLookup,
      delete: () => this.can().deleteLookup,
    },
    onOpen: (item) =>
      this.form.reset({
        name: item?.name ?? '',
        code: item?.code ?? '',
        isActive: item?.isActive ?? true,
      }),
    messages: {
      saved: 'تم الحفظ',
      deleted: 'تم الحذف',
      plural: 'قوائم الدراسات',
      confirmDelete: (item) =>
        `حذف «${item.name}» من ${this.current().label}؟ المستخدَم في سجلات لا يُحذف — عطّله بدلاً من ذلك.`,
    },
  });
  pager = new Pagination(() => this.crud.items());

  constructor() {
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((p) => {
        const tab = p.get('tab') as SettingsKind | null;
        this.kind.set(tab && KIND_KEYS.includes(tab) ? tab : 'studyBranches');
        this.form.controls.name.setValidators([
          Validators.required,
          Validators.maxLength(this.nameMaxLength()),
        ]);
        this.form.controls.name.updateValueAndValidity();
        this.form.controls.code.setValidators(
          this.isBeneficiary()
            ? [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]
            : [],
        );
        this.form.controls.code.updateValueAndValidity();
        this.crud.reload(true);
      });
  }

  setKind(kind: SettingsKind) {
    this.router.navigate([], {
      queryParams: { tab: kind === 'studyBranches' ? null : kind },
      queryParamsHandling: 'merge',
    });
  }

  save() {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.crud.save({
      name: v.name.trim(),
      isActive: v.isActive,
      ...(this.isBeneficiary() ? { code: v.code.trim() } : {}),
    });
  }

  private simpleKind() {
    return this.kind() as StudySimpleLookupKind;
  }
}
