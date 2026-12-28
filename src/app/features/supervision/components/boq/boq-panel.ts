import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { liveReload } from '@core/services/live-reload';
import { saveBlob } from '@core/utils/download';
import { Pagination } from '@core/utils/pagination';
import { ActionButton } from '@shared/ui/action-button';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { EmptyState } from '@shared/ui/empty-state';
import { errorMessage } from '@shared/ui/error-message';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption, normalizeSearch } from '@shared/ui/search-select';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionBoqsService } from '../../data-access/supervision-boqs.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import {
  Currency,
  SupervisionBoq,
  SupervisionItemsImportReport,
  SupervisionProject,
} from '../../data-access/supervision.models';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';
import { ExcelImport } from '../common/excel-import';

/**
 * جدول كميات المشروع بنسخه: كل استيراد أو إدخال نسخة جديدة تصير المعمول بها، والعقود القائمة تبقى على نسختها.
 * الأسعار التقديرية لا تصل إلا لمن يملك صلاحيتها (pricesHidden)، ولا يُنسخ له الجدول كي لا تضيع أسعاره.
 */
@Component({
  selector: 'app-boq-panel',
  imports: [
    DatePipe,
    RouterLink,
    ActionButton,
    Alert,
    EmptyState,
    Pager,
    SearchSelect,
    SelectOption,
    AmountPipe,
    QuantityPipe,
    ExcelImport,
  ],
  templateUrl: './boq-panel.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 16px; }
    .section-row th { background: var(--fill); text-align: start; color: var(--ink-700); }
    .description { min-width: 220px; white-space: pre-line; overflow-wrap: anywhere; }
    .versions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; margin-bottom: 14px; }
    .versions app-select { min-width: 240px; }
  `,
  ],
})
export class BoqPanel {
  private service = inject(SupervisionBoqsService);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);
  private latestList = latestRequest();
  private latestBoq = latestRequest();

  project = input.required<SupervisionProject>();
  can = inject(SupervisionAccess).can;
  currencies = inject(SupervisionLookupsService).enum('currency');

  versions = signal<SupervisionBoq[]>([]);
  /** النسخة المختارة؛ 0 = المعمول بها */
  private chosen = signal(0);
  selectedId = computed(() => {
    const list = this.versions();
    return (
      list.find((v) => v.id === this.chosen())?.id ??
      list.find((v) => v.isCurrent)?.id ??
      list[0]?.id ??
      0
    );
  });
  boq = signal<SupervisionBoq | null>(null);
  listing = signal(false);
  loading = signal(false);
  error = signal('');
  search = signal('');
  busy = signal<'' | 'export' | 'pricing' | 'delete'>('');
  importing = signal(false);
  currency = signal<number>(Currency.Usd);

  private projectId = computed(() => this.project().id);
  private found = computed(() => {
    const term = normalizeSearch(this.search());
    const items = this.boq()?.items ?? [];
    return term
      ? items.filter((i) =>
          normalizeSearch(`${i.code} ${i.description} ${i.section ?? ''}`).includes(term),
        )
      : items;
  });
  pager = new Pagination(() => this.found(), { size: 25 });
  hasContracted = computed(() => !!this.boq()?.items.some((i) => i.contractedQuantity > 0));

  constructor() {
    liveReload('supervision', () => this.load(), {
      keys: () => [`SupervisionProject:${this.project().id}`],
    });
    // المشروع يُستبدل بنسخة أحدث بعد كل حفظ فيه: تُعاد القراءة حين يتغيّر المشروع نفسه لا نسخته
    effect(() => {
      this.projectId();
      untracked(() => {
        this.versions.set([]);
        this.boq.set(null);
        this.chosen.set(0);
        this.load();
      });
    });
  }

  load() {
    this.latestList(this.service.byProject(this.project().id), this.listing, this.error, (list) => {
      this.versions.set(list);
      this.loadItems();
    });
  }

  choose(id: number) {
    this.chosen.set(id);
    this.pager.go(1);
    this.loadItems();
  }

  private loadItems() {
    const id = this.selectedId();
    if (!id) {
      this.boq.set(null);
      return;
    }
    this.latestBoq(this.service.get(id), this.loading, this.error, (boq) => this.boq.set(boq));
  }

  send = (file: File, dryRun: boolean) =>
    this.service.import(this.project().id, file, this.currency(), dryRun);
  template = () => this.service.template();

  imported(report: SupervisionItemsImportReport) {
    this.importing.set(false);
    this.toast.success(`حُفظت النسخة ${report.versionNumber} بـ ${report.total} بنداً`, 'upload');
    this.chosen.set(0);
    this.load();
  }

  export(boq: SupervisionBoq, forPricing: boolean) {
    if (this.busy()) return;
    this.busy.set(forPricing ? 'pricing' : 'export');
    const name = `${forPricing ? 'جدول-للتسعير' : 'جدول-الكميات'}-${this.project().code}-${boq.versionNumber}.xlsx`;
    this.service.export(boq.id, forPricing).subscribe({
      next: (blob) => {
        this.busy.set('');
        saveBlob(blob, name.replace(/[\\/:*?"<>|]/g, '-'));
      },
      error: (e) => this.failed(e, 'تعذّر تنزيل الجدول'),
    });
  }

  async remove(boq: SupervisionBoq) {
    const sure = await this.confirm.ask(
      `حذف النسخة ${boq.versionNumber} من جدول الكميات؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف نسخة',
      'delete',
    );
    if (!sure || this.busy()) return;
    this.busy.set('delete');
    this.service.remove(boq.id).subscribe({
      next: () => {
        this.busy.set('');
        this.toast.success('حُذفت النسخة', 'delete');
        this.chosen.set(0);
        this.load();
      },
      error: (e) => this.failed(e, 'تعذّر حذف النسخة'),
    });
  }

  private failed(e: unknown, fallback: string) {
    this.busy.set('');
    this.toast.error(errorMessage(e, fallback));
  }
}
