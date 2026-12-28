import { ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { of } from 'rxjs';
import { localDateInput } from '@core/utils/format';
import { SelectSearch } from '@shared/ui/search-select';
import { SupervisionContractsService } from '../data-access/supervision-contracts.service';
import {
  SupervisionContract,
  SupervisionContractItem,
  SupervisionFinding,
} from '../data-access/supervision.models';
import { FieldLists } from './field-lists';
import { PagedRows } from './paged-rows';
import { formReady } from './reveal-invalid';
import {
  CheckForm,
  CheckLink,
  FindingForm,
  FollowUpForm,
  FollowedFinding,
  checkForm,
  checkValue,
  findingForm,
  findingValue,
  followUpForm,
  followUpValue,
} from './visit-results-form';

const ITEMS_SHOWN = 50;

/**
 * صفحة إدخال كشف ميداني: وقته، وفحوصه، وملاحظات يفتحها، ومتابعة ملاحظات العقد السابقة. ترسم قوائمه
 * `app-field-results-fields`، وتضيف الصفحة إليه بقية نموذجها.
 */
export abstract class FieldResultsEntry {
  protected host = inject<ElementRef<HTMLElement>>(ElementRef);
  private contractsApi = inject(SupervisionContractsService);

  readonly endOfToday = `${localDateInput()}T23:59`;
  readonly visitedAt = new FormControl('', {
    nonNullable: true,
    validators: Validators.required,
  });
  readonly lists = {
    checks: new FormArray<CheckForm>([]),
    findings: new FormArray<FindingForm>([]),
    followUps: new FormArray<FollowUpForm>([]),
  };
  readonly checks = new PagedRows(this.lists.checks);
  readonly findings = new PagedRows(this.lists.findings);
  readonly followUps = new PagedRows(this.lists.followUps);
  /** يزيد مع كل محاولة حفظ كشفت سطراً ناقصاً: حالة الحقول ليست إشارات */
  readonly attempts = signal(0);

  private visited = toSignal(this.visitedAt.valueChanges, { initialValue: '' });
  readonly visitDay = computed(() => this.visited().slice(0, 10));
  /** مواعيد المعالجة والزيارة التالية لا تكون قبل يوم الزيارة */
  protected notBeforeVisit: ValidatorFn = (control) => {
    const day = this.visitedAt.value.slice(0, 10);
    return control.value && day && control.value < day ? { beforeVisit: true } : null;
  };

  /** بنود العقد لمن يعرض العقود؛ وإلا يختفي الحقل */
  private items = signal<SupervisionContractItem[]>([]);
  readonly hasItems = computed(() => this.items().length > 0);
  private itemLabels = computed(
    () => new Map(this.items().map((i) => [i.id, `${i.code} — ${i.description}`])),
  );
  findItems: SelectSearch = (term) => {
    const words = term.trim();
    return of(
      [...this.itemLabels()]
        .filter(([, label]) => label.includes(words))
        .slice(0, ITEMS_SHOWN)
        .map(([value, label]) => ({ value, label })),
    );
  };
  itemLabel = (id: number | null) => (id ? (this.itemLabels().get(id) ?? null) : null);

  /** ما يُربط به الفحص: ملاحظات هذا النموذج، ثم ملاحظات العقد السابقة */
  readonly links = computed<{ value: CheckLink; label: string }[]>(() => [
    ...this.findings.all().map((row, i) => ({ value: row, label: this.findingLabel(row, i) })),
    ...this.followUps.all().map((row) => {
      const finding = row.controls.finding.value;
      return { value: finding.id, label: `${finding.refNumber} — ${finding.description}` };
    }),
  ]);

  protected constructor() {
    this.visitedAt.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      for (const row of this.lists.findings.controls)
        row.controls.dueDate.updateValueAndValidity({ emitEvent: false });
      for (const row of this.lists.followUps.controls)
        row.updateValueAndValidity({ emitEvent: false });
    });
  }

  findingLabel(row: FindingForm, index: number) {
    const { refNumber, description } = row.getRawValue();
    return `${refNumber ?? `ملاحظة جديدة ${index + 1}`}${description ? ` — ${description}` : ''}`;
  }

  addCheck() {
    this.checks.append(checkForm());
  }

  addFinding() {
    this.findings.append(findingForm(this.notBeforeVisit));
  }

  /** فحص غير مطابق: ملاحظة بنصه وبنده، مربوطة به */
  openFinding(check: CheckForm) {
    const { subject, contractItemId } = check.getRawValue();
    const finding = findingForm(this.notBeforeVisit, { description: subject, contractItemId });
    this.findings.append(finding);
    check.controls.link.setValue(finding);
  }

  /** فحص مربوط بملاحظة حُذفت يعود بلا ربط */
  removeFinding(index: number) {
    const removed = this.lists.findings.at(index);
    for (const check of this.lists.checks.controls)
      if (check.controls.link.value === removed) check.controls.link.setValue(null);
    this.findings.remove(index);
  }

  /** ما يمنع الحفظ: حقل ناقص يُنقل إليه التركيز (نص فارغ)، أو رسالة بأول سطر ناقص في القوائم؛ null = جاهز */
  protected problem(form: FormGroup): string | null {
    const reveal = () => {
      formReady(form, this.host);
      this.attempts.update((n) => n + 1);
    };
    const { checks, findings, followUps } = this.lists;
    const arrays: readonly unknown[] = [checks, findings, followUps];
    if (Object.values(form.controls).some((c) => c.invalid && !arrays.includes(c))) {
      reveal();
      return '';
    }
    const problems: [string, FormArray, () => number][] = [
      ['الفحص', checks, () => this.checks.openInvalid(reveal)],
      ['الملاحظة الجديدة', findings, () => this.findings.openInvalid(reveal)],
      ['متابعة الملاحظة', followUps, () => this.followUps.openInvalid(reveal)],
    ];
    const bad = problems.find(([, array]) => array.invalid);
    if (!bad) return null;
    const row = bad[2]();
    const place =
      bad[1] === followUps ? followUps.at(row - 1).controls.finding.value.refNumber : row;
    return `أكمل ${bad[0]} ${place} قبل الحفظ`;
  }

  protected listsValue() {
    const { checks, findings, followUps } = this.lists;
    return {
      findings: findings.controls.map(findingValue),
      checks: checks.controls.map((row) => checkValue(row, findings.controls)),
      followUps: followUps.controls.filter((row) => row.value.result).map(followUpValue),
    };
  }

  protected fillLists(lists: FieldLists) {
    const findings = lists.findings.map((f) => findingForm(this.notBeforeVisit, f));
    this.findings.replace(findings);
    this.checks.replace(
      lists.checks.map((check) =>
        checkForm(check, findings.find((f) => f.value.id === check.findingId) ?? check.findingId),
      ),
    );
    this.followUps.replace(this.followed(lists));
  }

  protected setPending(findings: readonly SupervisionFinding[]) {
    this.followUps.replace(findings.map((f) => followUpForm(this.notBeforeVisit, f)));
  }

  /** عقد آخر: ما رُبط ببنود العقد السابق وملاحظاته يعود بلا ربط */
  protected unlinkContract() {
    this.items.set([]);
    for (const { controls } of this.lists.findings.controls) controls.contractItemId.setValue(null);
    for (const { controls } of this.lists.checks.controls) {
      controls.contractItemId.setValue(null);
      if (typeof controls.link.value === 'number') controls.link.setValue(null);
    }
  }

  protected loadItems(contractId: number, next?: (contract: SupervisionContract) => void) {
    this.contractsApi.get(contractId).subscribe({
      next: (contract) => {
        this.items.set(contract.items);
        next?.(contract);
      },
      // حقل البند اختياري: يختفي ويُحفظ الباقي
      error: () => this.items.set([]),
    });
  }

  /** ملاحظات العقد السابقة بترتيب مراجعها: ما تابعه هذا الكشف، وما لم يتابعه بعد */
  private followed(lists: FieldLists) {
    const saved = lists.followUps.map((f) => {
      const finding: FollowedFinding = {
        id: f.findingId,
        refNumber: f.refNumber,
        description: f.description,
        location: null,
        dueDate: null,
        isOverdue: false,
      };
      return followUpForm(this.notBeforeVisit, finding, f);
    });
    const pending = lists.pendingFindings.map((f) => followUpForm(this.notBeforeVisit, f));
    return [...saved, ...pending].sort(
      (a, b) => a.controls.finding.value.refNumber - b.controls.finding.value.refNumber,
    );
  }
}
