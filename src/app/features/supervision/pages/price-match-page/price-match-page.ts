import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Pagination } from '@core/utils/pagination';
import { ActionButton } from '@shared/ui/action-button';
import { ActionIcon } from '@shared/ui/action-icon';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { ToastService } from '@shared/ui/toast.service';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { PriceMatchFormDialog } from '../../components/acceptance/price-match-form-dialog';
import { ExcelImport } from '../../components/common/excel-import';
import { SupervisionPriceMatchesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionAccess } from '../../data-access/supervision-access';
import {
  SupervisionItemsImportReport,
  SupervisionPriceMatch,
  SupervisionPriceMatchLine,
} from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { NetPipe } from '../../utils/net-adjustment';
import { AmountPipe, QuantityPipe } from '../../utils/supervision-format';

/**
 * مطابقة الكميات والكشوف المالية PC_04_01: لكل بند كميته في الكشوف وكميته المعتمدة ميدانياً، وقيمة الفرق بسعر العقد،
 * ثم ما يُحسم من المقاول وما يُضاف له. الأرقام كلها من الخادم، وتتجمّد عند الإرسال للتوقيع.
 */
@Component({
  selector: 'app-price-match-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionButton,
    ActionIcon,
    EmptyState,
    Pager,
    AcceptancePage,
    ExcelImport,
    PriceMatchFormDialog,
    AmountPipe,
    NetPipe,
    QuantityPipe,
  ],
  templateUrl: './price-match-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`.description { min-width: 200px; overflow-wrap: anywhere; }`],
})
export class PriceMatchPage {
  private service = inject(SupervisionPriceMatchesService);
  private toast = inject(ToastService);

  can = inject(SupervisionAccess).can;
  page = new AcceptanceRecord<SupervisionPriceMatch>(this.service);
  editing = signal(false);
  importing = signal(false);
  /** البنود التي تختلف كميتاها وحدها */
  differentOnly = signal(false);
  private shown = computed(() => {
    const lines = this.page.record()?.lines ?? [];
    return this.differentOnly() ? lines.filter((l) => l.difference !== 0) : lines;
  });
  lines = new Pagination<SupervisionPriceMatchLine>(() => this.shown(), { size: 25 });

  send = (file: File, dryRun: boolean) => this.service.importLines(this.page.id(), file, dryRun);
  template = () => this.service.template(this.page.id());

  imported(report: SupervisionItemsImportReport) {
    this.importing.set(false);
    this.toast.success(`حُفظت كميات الكشوف من الملف (${report.total})`, 'upload');
    this.page.load();
  }

  saved(match: SupervisionPriceMatch) {
    this.editing.set(false);
    this.page.show(match);
  }
}
