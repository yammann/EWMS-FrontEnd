import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { liveReload } from '@core/services/live-reload';
import { Pagination } from '@core/utils/pagination';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { latestRequest } from '@shared/ui/track-request';
import { SupervisionReportsService } from '../../data-access/supervision-reports.service';
import {
  SupervisionQuantitySummary,
  SupervisionQuantitySummaryItem,
} from '../../data-access/supervision.models';
import { AmountPipe, PercentPipe, QuantityPipe } from '../../utils/supervision-format';

/** المنفَّذ من بنود العقد حتى آخر محضر مؤرشف: النسبة وقيمتها، ثم كل بند بما نُفّذ منه وما بقي وما زاد */
@Component({
  selector: 'app-quantity-summary-panel',
  imports: [DatePipe, RouterLink, Alert, EmptyState, Pager, AmountPipe, PercentPipe, QuantityPipe],
  templateUrl: './quantity-summary-panel.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    :host { display: grid; gap: 20px; }
    .description { min-width: 200px; overflow-wrap: anywhere; }
    .share { min-width: 110px; }
    .bar { display: block; height: 6px; margin-top: 6px; border-radius: var(--radius-full); background: var(--fill); overflow: hidden; }
    .bar i { display: block; height: 100%; border-radius: inherit; background: var(--brand-500); }
    .over .bar i { background: var(--danger-600); }
  `,
  ],
})
export class QuantitySummaryPanel {
  private service = inject(SupervisionReportsService);

  contractId = input.required<number>();
  summary = signal<SupervisionQuantitySummary | null>(null);
  loading = signal(false);
  error = signal('');
  private latest = latestRequest();
  /** ما تجاوز كمية العقد وحده */
  overOnly = signal(false);
  overCount = computed(
    () => this.summary()?.items.filter((i) => i.overrunQuantity > 0).length ?? 0,
  );
  items = new Pagination<SupervisionQuantitySummaryItem>(
    () => {
      const items = this.summary()?.items ?? [];
      return this.overOnly() ? items.filter((i) => i.overrunQuantity > 0) : items;
    },
    { size: 25 },
  );

  constructor() {
    effect(() => {
      this.contractId();
      this.load();
    });
    liveReload('supervision', () => this.load(), {
      keys: () => [`SupervisionContract:${this.contractId()}`],
    });
  }

  load() {
    this.latest(this.service.quantitySummary(this.contractId()), this.loading, this.error, (s) =>
      this.summary.set(s),
    );
  }

  width = (percent: number) => `${Math.min(100, percent)}%`;
}
