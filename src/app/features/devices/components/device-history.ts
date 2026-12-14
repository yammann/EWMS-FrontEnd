import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { DeviceService } from '../data-access/device.service';
import { DeviceInventoryLog } from '../data-access/device.models';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { latestRequest } from '@shared/ui/track-request';

/** سجل التغييرات لموقع أو جهاز أو تركيب (من غيّر ماذا ومتى، ومن أظهر كلمة السر) */
@Component({
  selector: 'app-device-history',
  imports: [EmptyState, Alert, UtcPipe, DatePipe, Modal, Pager],
  template: `
    <app-modal [heading]="'سجل: ' + title()" subheading="من غيّر ماذا ومتى — الأحدث أولاً" size="lg" (closed)="closed.emit()">
      <div class="modal-body">
        <app-alert [message]="error()" />
        @if (loading() && !items().length) { <app-empty-state>جارٍ التحميل…</app-empty-state> }
        @else if (!items().length) { <app-empty-state>لا يوجد سجل بعد</app-empty-state> }
        @else {
          <ol class="log">
            @for (l of items(); track l.id) {
              <li class="a-{{ l.action }}">
                <div class="head"><strong>{{ l.userName }}</strong> {{ l.actionAr }}<time>{{ l.createdAt | utc | date:'yyyy/MM/dd — HH:mm' }}</time></div>
                @if (l.details) { <pre>{{ l.details }}</pre> }
              </li>
            }
          </ol>
          <app-pager [sizes]="[]" [page]="page()" [pageSize]="20" [total]="total()" [disabled]="loading()" (pageChange)="load($event)" />
        }
      </div>
      <footer class="modal-actions"><button type="button" class="ghost" (click)="closed.emit()">إغلاق</button></footer>
    </app-modal>`,
  styles: [
    `
    .log { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .log li { padding: 10px 12px; border-radius: var(--radius-md); background: var(--fill); border-inline-start: 3px solid var(--border-strong); }
    .log li.a-4, .log li.a-5 { border-inline-start-color: var(--warning-700); }
    .log li.a-3 { border-inline-start-color: var(--danger-700); }
    .log li.a-1, .log li.a-7 { border-inline-start-color: var(--brand-600); }
    .head { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; font-size: var(--text-md); }
    time { margin-inline-start: auto; font-size: var(--text-sm); color: var(--ink-400); font-variant-numeric: tabular-nums; }
    pre { margin: 6px 0 0; white-space: pre-wrap; font-family: inherit; font-size: var(--text-base); color: var(--ink-600); }
  `,
  ],
})
export class DeviceHistory implements OnInit {
  /** تحميل الصفحة: كل تحميل يلغي السابق (لا يستبدل ردٌّ متأخر النتيجةَ الأحدث) */
  private latest = latestRequest();
  private service = inject(DeviceService);

  kind = input.required<'site' | 'device' | 'installation'>();
  entityId = input.required<number>();
  title = input('');
  closed = output<void>();

  items = signal<DeviceInventoryLog[]>([]);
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
      this.service.history(this.kind(), this.entityId(), page),
      this.loading,
      this.error,
      (r) => {
        this.items.set(r.items);
        this.total.set(r.totalCount);
      },
    );
  }
}
