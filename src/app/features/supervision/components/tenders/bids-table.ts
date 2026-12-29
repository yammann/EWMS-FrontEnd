import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyState } from '@shared/ui/empty-state';
import { SupervisionBid, SupervisionTender } from '../../data-access/supervision.models';
import { AmountPipe } from '../../utils/supervision-format';
import { SupervisionChip } from '../common/supervision-chip';

/** سجل عروض العملية بترتيب استلامها، وتأمين كل منها وحاله. العلامات تظهر أعمدتها متى قُيّم أول عرض. */
@Component({
  selector: 'app-bids-table',
  imports: [DatePipe, RouterLink, EmptyState, AmountPipe, SupervisionChip],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  template: `
    @let t = tender();
    <section class="panel">
      <div class="panel-heading"><h2>العروض @if (t.bids.length) { <span class="count">({{ t.bids.length }})</span> }</h2>
        @if (t.canReceiveBids) { <button type="button" class="btn" (click)="add.emit()">+ تسجيل عرض</button> }</div>
      @if (!t.bids.length) {
        <app-empty-state><h3>لا عروض بعد</h3><p>يُسجَّل كل عرض بوقت استلامه ومن سلّمه، ما دام التقديم مفتوحاً.</p></app-empty-state>
      } @else {
        <div class="table-wrap"><table>
          <thead><tr><th>الرقم</th><th>المقاول</th><th>الاستلام</th><th>التأمين الأولي</th>@if (shows().docs) { <th>الوثائق</th> }@if (shows().technical) { <th>الفني</th> }<th>الحالة</th></tr></thead>
          <tbody>
            @for (b of t.bids; track b.id) {
              <tr>
                <td class="num">{{ b.sequence }}</td>
                <td class="wrap"><a class="number" [routerLink]="['/supervision/bids', b.id]">{{ b.contractorName }}</a>
                  @if (b.contractorCompany) { <span class="sub">{{ b.contractorCompany }}</span> }
                  @for (w of b.warnings; track w) { <span class="sub soon">{{ w }}</span> }</td>
                <td class="nowrap">{{ b.receivedAt | date:'yyyy/MM/dd' }}<span class="sub">{{ b.receivedAt | date:'HH:mm' }}@if (b.deliveredBy) {<span>، سلّمه {{ b.deliveredBy }}</span>}</span></td>
                <td class="num nowrap">{{ b.guaranteeExempt ? 'معفى' : b.guaranteeHeld || t.initialGuaranteeAmount ? (b.guaranteeHeld | amount:t.currency) : '—' }}</td>
                @if (shows().docs) { <td class="num">{{ b.docsScore ?? '—' }}</td> }
                @if (shows().technical) { <td class="num">{{ b.technicalScore ?? '—' }}</td> }
                <td><app-supervision-chip kind="bid" [status]="b.status" [name]="b.statusName" />
                  @if (b.exclusionReason) { <span class="sub">{{ b.exclusionReason }}</span> }</td>
              </tr>
            }
          </tbody>
        </table></div>
      }
    </section>`,
})
export class BidsTable {
  tender = input.required<SupervisionTender>();
  add = output<void>();

  shows = computed(() => {
    const any = (has: (b: SupervisionBid) => boolean) => this.tender().bids.some(has);
    return {
      docs: any((b) => b.docsScore !== null),
      technical: any((b) => b.technicalScore !== null),
    };
  });
}
