import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MaintenanceService } from '../data-access/maintenance.service';
import { NotificationService } from '@core/services/notification.service';
import { MaintenanceTransfer } from '../data-access/maintenance.models';
import { Modal } from '@shared/ui/modal';
import { UtcPipe } from '@shared/pipes/format.pipes';

/** زر «طلبات تحويل بانتظارك (N)» في صفحة طلبات الصيانة — لمن يملك نقل طلبات القسم */
@Component({
  selector: 'app-pending-transfers-button',
  imports: [UtcPipe, DatePipe, RouterLink, Modal],
  template: `
    @if (items().length) {
      <button type="button" class="btn btn-warn" (click)="open.set(true)">طلبات تحويل بانتظارك ({{ items().length }})</button>
    }
    @if (open()) {
      <app-modal heading="طلبات التحويل بانتظار قرارك" subheading="افتح الطلب لقبول التحويل أو رفضه" size="lg" (closed)="open.set(false)">
        <div class="modal-body">
          <div class="table-wrap"><table>
            <thead><tr><th>الطلب</th><th>من</th><th>المقترح</th><th>السبب</th><th>التاريخ</th></tr></thead>
            <tbody>
              @for (t of items(); track t.id) {
                <tr>
                  <td><a class="number mono" [routerLink]="['/maintenance/requests', t.maintenanceRequestId]" (click)="open.set(false)">{{ t.requestNumber }}</a><small>{{ t.clientName }}</small></td>
                  <td>{{ t.requestedByName }}</td>
                  <td>{{ t.suggestedUserName || '—' }}</td>
                  <td class="wrap">{{ t.reason }}</td>
                  <td class="nowrap">{{ t.createdAt | utc | date:'yyyy/MM/dd' }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        </div>
        <footer class="modal-actions"><button type="button" class="ghost" (click)="open.set(false)">إغلاق</button></footer>
      </app-modal>
    }`,
  styles: [`.btn-warn { background: var(--accent); color: var(--on-brand); }`],
})
export class PendingTransfersButton {
  private service = inject(MaintenanceService);
  items = signal<MaintenanceTransfer[]>([]);
  open = signal(false);

  constructor() {
    this.load();
    inject(NotificationService)
      .incoming$.pipe(takeUntilDestroyed())
      .subscribe((n) => {
        if (n.relatedEntityType === 'MaintenanceRequest') this.load();
      });
  }

  load() {
    this.service.pendingTransfers().subscribe({ next: (l) => this.items.set(l), error: () => {} });
  }
}
