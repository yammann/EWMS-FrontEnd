import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { saveBlob } from '@core/utils/download';
import { fileSize } from '@core/utils/file-size';
import { Pagination } from '@core/utils/pagination';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { errorMessage } from '@shared/ui/error-message';
import { Icon } from '@shared/ui/icon';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionItemsImportReport } from '../../data-access/supervision.models';

/** حدّا الخادم للملف (ExcelUpload) */
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_ROWS = 5000;

type RowFilter = 'all' | 'rejected' | 'warned';

/**
 * استيراد أسطر من Excel في الإشراف (جدول كميات، بنود عقد، كميات محضر حصر، مواد مطابقة): اختيار الملف ← معاينة لا تحفظ شيئاً
 * ← حفظ. الخادم يقبل الملف كاملاً أو لا شيء: سطر واحد فيه خطأ يوقفه، فيُصحَّح الملف ويُعاد اختياره.
 */
@Component({
  selector: 'app-excel-import',
  imports: [ActionButton, Alert, Icon, Modal, Pager],
  templateUrl: './excel-import.html',
  styles: [
    `
    .steps { margin: 0; padding-inline-start: 20px; display: grid; gap: 4px; font-size: var(--text-base); color: var(--ink-600); }
    .link-btn { display: inline; min-height: 0; padding: 0; border: 0; background: none; color: var(--brand-700); font: inherit; font-weight: 700; text-decoration: underline; box-shadow: none; }
    .summary { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--fill); font-size: var(--text-base); }
    .summary .amount { margin-inline-start: auto; font-weight: 700; font-variant-numeric: tabular-nums; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chips button { min-height: 30px; padding: 0 12px; border-radius: var(--radius-full); background: var(--fill); color: var(--ink-600); font-size: var(--text-base); font-weight: 700; box-shadow: none; }
    .chips button.on { background: var(--brand-600); color: var(--on-brand); }
    .table-wrap { max-height: 340px; overflow: auto; }
    table { min-width: 0; }
    td { vertical-align: top; }
    .desc { overflow-wrap: anywhere; }
    .state { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; font-weight: 700; }
    tr.rejected .state, tr.rejected .message { color: var(--danger-700); }
    tr.warned .state, tr.warned .message { color: var(--warning-700); }
    tr.warned { background: var(--warning-50); }
    tr.rejected { background: var(--danger-50); }
  `,
  ],
})
export class ExcelImport {
  heading = input.required<string>();
  subheading = input('معاينة أولاً — لا يُحفظ شيء قبل تأكيدك');
  /** يرسل الملف: معاينة (dryRun) أو حفظ */
  send =
    input.required<(file: File, dryRun: boolean) => Observable<SupervisionItemsImportReport>>();
  /** قالب الاستيراد واسم ملفه */
  template = input<(() => Observable<Blob>) | null>(null);
  templateName = input('قالب-الاستيراد.xlsx');
  templateHint = input('واملأه (التعليمات في ورقته الثانية).');
  /** عنوان المجموع المحسوب من الملف (قيمة البنود، قيمة الفروق) وعملته */
  amountLabel = input('المجموع');
  amountUnit = input('');
  /** ما يحدث للبيانات الحالية عند الحفظ (يستبدل البنود، نسخة جديدة…) */
  effectNote = input('');
  /** خيار خارج الملف يغيّر المعاينة (عملة الأسعار): تغيّره يعيدها */
  option = input<unknown>(null);
  saved = output<SupervisionItemsImportReport>();
  closed = output<void>();

  file = signal<File | null>(null);
  report = signal<SupervisionItemsImportReport | null>(null);
  busy = signal(false);
  error = signal('');
  filter = signal<RowFilter>('all');

  rejected = computed(() => this.report()?.rows.filter((r) => !r.ok).length ?? 0);
  warned = computed(() => this.report()?.rows.filter((r) => r.ok && r.message).length ?? 0);
  rows = computed(() => {
    const rows = this.report()?.rows ?? [];
    const filter = this.filter();
    if (filter === 'all') return rows;
    return rows.filter((r) => (filter === 'rejected' ? !r.ok : r.ok && !!r.message));
  });
  pager = new Pagination(() => this.rows());
  /** كل الأسطر صالحة: شرط الخادم للحفظ */
  ready = computed(() => {
    const r = this.report();
    return !!r && r.total > 0 && r.valid === r.total;
  });
  amount = computed(() => {
    const amount = this.report()?.amount;
    return amount == null ? '' : amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
  });
  readonly maxRows = MAX_ROWS.toLocaleString('en-US');

  constructor() {
    effect(() => {
      this.option();
      untracked(() => {
        if (this.file()) this.run(true);
      });
    });
  }

  downloadTemplate() {
    this.template()?.().subscribe({
      next: (blob) => saveBlob(blob, this.templateName()),
      error: (e) => this.error.set(errorMessage(e, 'تعذر تنزيل القالب')),
    });
  }

  picked(input: HTMLInputElement) {
    const file = input.files?.[0] ?? null;
    this.file.set(null);
    this.report.set(null);
    this.error.set('');
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name))
      this.error.set('الملف ليس ‎.xlsx — احفظه من Excel بهذه الصيغة ثم اختره.');
    else if (file.size > MAX_BYTES)
      this.error.set(`حجم الملف ${fileSize(file.size)}، والحد ${fileSize(MAX_BYTES)}.`);
    else {
      this.file.set(file);
      this.run(true);
    }
  }

  commit() {
    if (this.ready()) this.run(false);
  }

  private run(dryRun: boolean) {
    const file = this.file();
    if (!file || this.busy()) return;
    trackRequest(this.send()(file, dryRun), this.busy, this.error, (report) => {
      if (!dryRun) {
        this.saved.emit(report);
        return;
      }
      this.report.set(report);
      this.filter.set(report.valid < report.total ? 'rejected' : 'all');
      this.pager.go(1);
    });
  }
}
