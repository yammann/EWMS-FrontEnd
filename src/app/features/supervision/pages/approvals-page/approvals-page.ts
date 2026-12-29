import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SigningQueueService } from '@core/services/signing-queue.service';
import { daysAr } from '@core/utils/arabic-count';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { PageHeader } from '@shared/ui/page-header';
import { Pager } from '@shared/ui/pager';
import { SupervisionApprovalsService } from '../../data-access/supervision-approvals.service';
import { SupervisionPendingApproval } from '../../data-access/supervision.models';
import { documentLink } from '../../utils/document-kinds';
import { PagedList } from '../../utils/paged-list';

/** انتظار أطول من هذا يُلوَّن */
const LONG_WAIT_DAYS = 3;

/**
 * «بانتظار توقيعي» في الإشراف: كل توقيع جاء دوره وأستطيع كتابته، بمنصب أو بعضوية لجنة، الأقدم انتظاراً أولاً.
 * القرار من صفحة الوثيقة لا من هنا، كي لا تُوقَّع وثيقة لم تُفتح.
 */
@Component({
  selector: 'app-supervision-approvals-page',
  imports: [DatePipe, RouterLink, Alert, EmptyState, PageHeader, Pager],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="بانتظار توقيعي" subtitle="افتح الوثيقة لمراجعتها ثم وقّعها من صفحتها" />
      <app-alert [message]="list.error()" retryLabel="إعادة المحاولة" (retry)="list.load()" />
      <section class="panel">
        @if (list.loading() && !list.rows().length) { <app-empty-state>جارٍ التحميل…</app-empty-state> }
        @else if (!list.rows().length && !list.error()) {
          <app-empty-state><h3>لا وثيقة تنتظر توقيعك</h3><p>يصلك إشعار حين يحين دورك.</p></app-empty-state>
        } @else if (list.rows().length) {
          <div class="table-wrap"><table>
            <thead><tr><th>الوثيقة</th><th>المشروع والعقد أو العملية</th><th>توقّعها بصفة</th><th>تنتظرك منذ</th><th></th></tr></thead>
            <tbody>
              @for (a of list.rows(); track a.id) {
                <tr>
                  <td><a class="number" [routerLink]="link(a)">{{ a.documentNumber }}</a><span class="cell-strong wrap block">{{ a.documentKindName }}</span>
                    <span class="sub">{{ a.documentDate | date:'yyyy/MM/dd' }}</span></td>
                  <td class="wrap">{{ a.projectName ?? 'كل عمليات التعاقد في الفرع' }}
                    @if (a.contractId) { <span class="sub">{{ a.contractNumber || a.contractTitle }}، {{ a.contractorName }}</span> } @else if (a.tenderId) { <span class="sub">{{ a.tenderTitle }}، {{ a.tenderNumber }}</span> } @else { <span class="sub mono">{{ a.projectCode }}</span> }</td>
                  <td>{{ a.capacity }}@if (a.isClearance) { <span class="sub">مخالصة تقبل حسماً</span> }</td>
                  <td class="nowrap"><span [class.soon]="a.waitingDays >= longWait">{{ a.waitingDays ? days(a.waitingDays) : 'اليوم' }}</span></td>
                  <td class="actions-cell"><a class="btn btn-sm" [routerLink]="link(a)" [attr.aria-label]="'مراجعة وتوقيع ' + a.documentKindName + ' ' + a.documentNumber">مراجعة وتوقيع</a></td>
                </tr>
              }
            </tbody>
          </table></div>
          <app-pager [sizes]="[]" [page]="list.page()" [pageSize]="list.pageSize" [total]="list.total()" [disabled]="list.loading()" (pageChange)="list.goTo($event)" />
        }
      </section>
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`.actions-cell { text-align: end; white-space: nowrap; }`],
})
export class SupervisionApprovalsPage {
  private service = inject(SupervisionApprovalsService);

  readonly longWait = LONG_WAIT_DAYS;
  days = daysAr;
  link = (a: SupervisionPendingApproval) =>
    documentLink({ id: a.documentId, kind: a.documentKind });
  list = new PagedList<SupervisionPendingApproval>({
    filter: () => ({}),
    fetch: (q) => this.service.pending(q),
  });

  constructor() {
    inject(SigningQueueService).refresh();
  }
}
