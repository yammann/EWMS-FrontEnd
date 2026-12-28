import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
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
import { SupervisionPriceMatchesService } from '../../data-access/supervision-acceptances.service';
import {
  SupervisionPriceMatch,
  SupervisionPriceMatchLine,
} from '../../data-access/supervision.models';
import { itemMatch } from '../../utils/item-match';
import { NetPipe } from '../../utils/net-adjustment';
import { PagedRows } from '../../utils/paged-rows';
import { priceMatchInput } from '../../utils/report-inputs';
import { formReady } from '../../utils/reveal-invalid';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';

const MAX_QUANTITY = 999_999_999;

const lineForm = (line: SupervisionPriceMatchLine) =>
  new FormGroup({
    item: new FormControl(line, { nonNullable: true }),
    /** فارغة = لم يرد في الكشوف (صفر) */
    statements: new FormControl(line.statementsQuantity || null, [
      Validators.min(0),
      Validators.max(MAX_QUANTITY),
      maxDecimals(3),
    ]),
    note: new FormControl(line.note ?? '', { nonNullable: true }),
  });
type LineForm = ReturnType<typeof lineForm>;

/**
 * شبكة كميات الكشوف: كل بنود العقد بكمياتها المعتمدة ميدانياً، ولكل بند كميته الإجمالية في الكشوف المالية. الفرق وقيمته
 * يظهران أثناء الكتابة، والمجاميع من الخادم بعد الحفظ.
 */
@Component({
  selector: 'app-price-match-entry-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    ActionButton,
    Alert,
    EmptyState,
    PageForm,
    PageHeader,
    Pager,
    AmountPipe,
    NetPipe,
    QuantityPipe,
  ],
  templateUrl: './price-match-entry-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/form-sections.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
    '../../styles/item-grid.scss',
  ],
  styles: [
    `
    .row { grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1.5fr); }
    @media (max-width: 1000px) { .row { grid-template-columns: repeat(3, minmax(0, 1fr)); } .fixed, .note { grid-column: 1 / -1; } }
    @media (max-width: 560px) { .row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  `,
  ],
})
export class PriceMatchEntryPage {
  private service = inject(SupervisionPriceMatchesService);
  private router = inject(Router);
  private toast = inject(ToastService);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  match = signal<SupervisionPriceMatch | null>(null);
  loading = signal(false);
  loadError = signal('');
  saving = signal(false);
  error = signal('');
  form = new FormGroup({ lines: new FormArray<LineForm>([]) });
  lines = new PagedRows(this.form.controls.lines);
  writtenCount = computed(
    () => this.lines.all().filter((row) => row.controls.statements.value !== null).length,
  );
  search = signal('');

  constructor() {
    this.load();
  }

  load() {
    trackRequest(this.service.withAllItems(this.id), this.loading, this.loadError, (match) => {
      if (!match.document.canEdit) {
        this.toast.info(`المطابقة ${match.document.statusName}، فلا تُعدَّل كمياتها.`);
        this.back();
        return;
      }
      this.match.set(match);
      this.lines.replace(match.lines.map(lineForm));
      this.form.markAsPristine();
    });
  }

  find(term: string) {
    this.search.set(term);
    this.lines.filter(itemMatch(term));
  }

  /** المعتمدة ناقص الكشوف: السالب يُحسم من المقاول */
  difference(row: LineForm) {
    const { item, statements } = row.getRawValue();
    return Math.round((item.approvedQuantity - (statements ?? 0)) * 1000) / 1000;
  }

  save() {
    if (this.saving()) return;
    this.error.set('');
    if (this.form.invalid) {
      const bad = this.lines.openInvalid(() => formReady(this.form, this.host));
      this.search.set('');
      const { code } = this.form.controls.lines.at(bad - 1).controls.item.value;
      this.error.set(`راجع كمية البند ${code} قبل الحفظ`);
      return;
    }
    const lines = this.form.controls.lines
      .getRawValue()
      .map((row) => ({
        contractItemId: row.item.contractItemId,
        statementsQuantity: row.statements,
        note: row.note.trim() || null,
      }))
      .filter((line) => line.statementsQuantity !== null || line.note);
    trackRequest(
      this.service.update(this.id, priceMatchInput(this.match()!, lines)),
      this.saving,
      this.error,
      () => {
        this.form.markAsPristine();
        this.toast.success('حُفظت كميات الكشوف', 'save');
        this.back();
      },
    );
  }

  private back() {
    this.router.navigate(['/supervision/price-matches', this.id]);
  }
}
