import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { maxDecimals } from '@core/utils/validators';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageForm } from '@shared/ui/page-form';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { ToastService } from '@shared/ui/toast.service';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  SupervisionQuantityLine,
  SupervisionQuantityReport,
} from '../../data-access/supervision.models';
import { PagedRows } from '../../utils/paged-rows';
import { quantityInput } from '../../utils/report-inputs';
import { formReady } from '../../utils/reveal-invalid';
import { QuantityPipe } from '../../utils/supervision-format';

const MAX_QUANTITY = 999_999_999;

const written = (row: {
  execution: number | null;
  supervision: number | null;
  contractor: number | null;
}) => row.execution !== null || row.supervision !== null || row.contractor !== null;

/** ملاحظة بلا كمية تضيع: البند بلا كمية لا يُرسل */
const noteNeedsQuantity: ValidatorFn = (row) =>
  row.value.note?.trim() && !written(row.value) ? { quantity: true } : null;

const lineForm = (line: SupervisionQuantityLine) => {
  const quantity = (value: number | null) =>
    new FormControl(value, [Validators.min(0), Validators.max(MAX_QUANTITY), maxDecimals(3)]);
  return new FormGroup(
    {
      item: new FormControl(line, { nonNullable: true }),
      execution: quantity(line.executionQuantity),
      supervision: quantity(line.supervisionQuantity),
      contractor: quantity(line.contractorQuantity),
      note: new FormControl(line.note ?? '', { nonNullable: true }),
    },
    noteNeedsQuantity,
  );
};
type LineForm = ReturnType<typeof lineForm>;

/**
 * شبكة كميات المحضر: كل بنود العقد، ولكل بند كميات الأطراف الثلاثة كما في الورقة. الإجمالي بعد المحضر يُحسب أثناء
 * الكتابة، ويُلوَّن ما زاد على كمية العقد. تُرسل البنود التي كُتبت لها كمية وحدها.
 */
@Component({
  selector: 'app-quantity-entry-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    EmptyState,
    PageForm,
    PageHeader,
    Pager,
    QuantityPipe,
  ],
  templateUrl: './quantity-entry-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    form { display: grid; gap: 16px; }
    .row { grid-template-columns: minmax(0, 2.4fr) repeat(3, minmax(0, 1fr)) minmax(0, 1fr) minmax(0, 1.4fr); }
    .fixed { display: grid; gap: 2px; align-content: center; overflow-wrap: anywhere; }
    .fixed .hint { margin: 0; }
    .after { display: grid; gap: 4px; align-content: start; font-size: var(--text-sm); color: var(--ink-600); }
    .after strong { min-height: 42px; display: grid; align-content: center; font-size: var(--text-md); color: var(--ink-900); font-variant-numeric: tabular-nums; }
    .row .form-error { grid-column: 1 / -1; }
    @media (max-width: 1000px) { .row { grid-template-columns: repeat(3, minmax(0, 1fr)); } .fixed { grid-column: 1 / -1; } .note { grid-column: span 2; } }
    @media (max-width: 560px) { .row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `,
  ],
})
export class QuantityEntryPage {
  private service = inject(SupervisionReportsService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  report = signal<SupervisionQuantityReport | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  form = new FormGroup({ lines: new FormArray<LineForm>([]) });
  lines = new PagedRows(this.form.controls.lines);
  writtenCount = computed(
    () => this.lines.all().filter((row) => written(row.getRawValue())).length,
  );
  search = signal('');

  constructor() {
    this.load();
  }

  load() {
    trackRequest(this.service.quantity(this.id, true), this.loading, this.loadError, (report) => {
      if (!report.document.canEdit) {
        this.toast.info(`المحضر ${report.document.statusName}، فلا تُعدَّل كمياته.`);
        this.router.navigate(['/supervision/quantities', this.id]);
        return;
      }
      this.report.set(report);
      this.lines.replace(report.lines.map(lineForm));
      this.form.markAsPristine();
    });
  }

  find(term: string) {
    this.search.set(term);
    const words = term.trim();
    this.lines.filter(
      words
        ? (row) => {
            const { code, description } = row.controls.item.value;
            return code.includes(words) || description.includes(words);
          }
        : null,
    );
  }

  /** إجمالي البند بعد المحضر: المعتمدة كمية الإشراف، وإلا التنفيذ؛ كمية المقاول وحدها لا تُحسب */
  total(row: LineForm) {
    const { item, execution, supervision } = row.getRawValue();
    const measured = supervision ?? execution;
    if (measured === null) return item.previousQuantity;
    return this.report()!.isCumulative
      ? measured
      : Math.round((item.previousQuantity + measured) * 1000) / 1000;
  }

  over(row: LineForm) {
    const more = this.total(row) - row.controls.item.value.contractQuantity;
    return Math.max(0, Math.round(more * 1000) / 1000);
  }

  save() {
    if (this.saving()) return;
    this.error.set('');
    if (this.form.invalid) {
      const bad = this.lines.openInvalid(() => formReady(this.form, this.host));
      this.search.set('');
      const { code } = this.form.controls.lines.at(bad - 1).controls.item.value;
      this.error.set(`راجع كميات البند ${code} قبل الحفظ`);
      return;
    }
    const lines = this.form.controls.lines
      .getRawValue()
      .filter(written)
      .map((row) => ({
        contractItemId: row.item.contractItemId,
        executionQuantity: row.execution,
        supervisionQuantity: row.supervision,
        contractorQuantity: row.contractor,
        note: row.note.trim() || null,
      }));
    trackRequest(
      this.service.updateQuantity(this.id, quantityInput(this.report()!, lines)),
      this.saving,
      this.error,
      () => {
        this.form.markAsPristine();
        this.toast.success('حُفظت الكميات', 'save');
        this.router.navigate(['/supervision/quantities', this.id]);
      },
    );
  }
}
