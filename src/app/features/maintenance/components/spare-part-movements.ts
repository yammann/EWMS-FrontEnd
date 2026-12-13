import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MaintenanceService } from '../data-access/maintenance.service';
import { SparePart, SparePartMovement } from '../data-access/spare-part.models';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { MoneyPipe, QtyPipe, UtcPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { latestRequest } from '@shared/ui/track-request';

/** سجل حركات القطعة (لا يُحذف ولا يُعدَّل) */
@Component({
  selector: 'app-spare-part-movements',
  imports: [EmptyState, Alert, UtcPipe, QtyPipe, MoneyPipe, DatePipe, RouterLink, Modal, Pager],
  styleUrls: ['../../../shared/styles/page-base.scss', '../../../shared/styles/list-tools.scss'],
  templateUrl: './spare-part-movements.html',
  styles: [
    `
    table { min-width: 0; }   /* الجدول داخل النافذة: لا يفرض عرض 700px العام */
    th, td { padding-inline: 8px; }
    td small { display: block; color: var(--ink-400); font-size: var(--text-xs); }
    .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .neg { color: var(--danger-700); }
    .mv { display: inline-block; padding: 2px 10px; border-radius: var(--radius-full); font-size: var(--text-sm); font-weight: 700; background: var(--fill); }
    .mv-1 { background: var(--brand-100); color: var(--brand-800); }
    .mv-2 { background: var(--warning-100); color: var(--warning-700); }
    .mv-3 { background: var(--info-100); color: var(--info-700); }
    .mv-4 { background: var(--fill-strong); color: var(--ink-700); }
  `,
  ],
})
export class SparePartMovements implements OnInit {
  /** تحميل الصفحة: كل تحميل يلغي السابق (لا يستبدل ردٌّ متأخر النتيجةَ الأحدث) */
  private latest = latestRequest();
  private service = inject(MaintenanceService);
  pageSize = 15;

  part = input.required<SparePart>();
  closed = output<void>();

  rows = signal<SparePartMovement[]>([]);
  total = signal(0);
  page = signal(1);
  loading = signal(false);
  error = signal('');

  ngOnInit() {
    this.load(1);
  }

  load(page: number) {
    this.page.set(page);
    this.latest(
      this.service.partMovements(this.part().id, page, this.pageSize),
      this.loading,
      this.error,
      (r) => {
        this.rows.set(r.items);
        this.total.set(r.totalCount);
      },
    );
  }
}
