import { DatePipe } from '@angular/common';
import { Component, booleanAttribute, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmptyState } from '@shared/ui/empty-state';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionBid } from '../../data-access/supervision.models';
import { AmountPipe } from '../../utils/supervision-format';
import { SupervisionChip } from '../common/supervision-chip';

/**
 * عروض عملية تعاقد: سجل استلامها في صفحتها (register)، ونتائجها في محضر جلسة. الأعمدة تظهر متى وُجد فيها شيء: العلامات
 * بعد أول تقييم.
 */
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
    @let s = shows();
    <section class="panel">
      <div class="panel-heading"><h2>{{ heading() }} @if (bids().length) { <span class="count">({{ bids().length }})</span> }</h2>
        @if (canAdd()) { <button type="button" class="btn" (click)="add.emit()">+ تسجيل عرض</button> }</div>
      @if (!bids().length) {
        <app-empty-state>@if (register()) { <h3>لا عروض بعد</h3><p>يُسجَّل كل عرض بوقت استلامه ومن سلّمه، ما دام التقديم مفتوحاً.</p> } @else { <p>لا عروض في هذه الجلسة.</p> }</app-empty-state>
      } @else {
        <div class="table-wrap"><table>
          <thead><tr><th>الرقم</th><th>المقاول</th>@if (register()) { <th>الاستلام</th><th>التأمين الأولي</th> }@if (s.docs) { <th>الوثائق</th> }@if (s.technical) { <th>الفني</th> }<th>الحالة</th>@if (s.evaluate) { <th aria-label="التقييم"></th> }</tr></thead>
          <tbody>
            @for (b of bids(); track b.id) {
              <tr>
                <td class="num">{{ b.sequence }}</td>
                <td class="wrap">@if (can().viewTenders) { <a class="number" [routerLink]="['/supervision/bids', b.id]">{{ b.contractorName }}</a> } @else { <span class="cell-strong">{{ b.contractorName }}</span> }
                  @if (b.contractorCompany) { <span class="sub">{{ b.contractorCompany }}</span> }
                  @for (w of b.warnings; track w) { <span class="sub soon">{{ w }}</span> }</td>
                @if (register()) {
                  <td class="nowrap">{{ b.receivedAt | date:'yyyy/MM/dd' }}<span class="sub">{{ b.receivedAt | date:'HH:mm' }}@if (b.deliveredBy) {<span>، سلّمه {{ b.deliveredBy }}</span>}</span></td>
                  <td class="num nowrap">{{ b.guaranteeExempt ? 'معفى' : b.guaranteeHeld || guaranteeRequired() ? (b.guaranteeHeld | amount:currency()) : '—' }}</td>
                }
                @if (s.docs) { <td class="num">{{ b.docsScore ?? '—' }}</td> }
                @if (s.technical) { <td class="num">{{ b.technicalScore ?? '—' }}</td> }
                <td><app-supervision-chip kind="bid" [status]="b.status" [name]="b.statusName" />
                  @if (b.exclusionReason) { <span class="sub">{{ b.exclusionReason }}</span> }</td>
                @if (s.evaluate) { <td>@if (evaluable(b)) { <a class="btn btn-ghost btn-sm" [routerLink]="['/supervision/bids', b.id, 'evaluate']">{{ evaluated(b) ? 'تعديل التقييم' : 'تقييم' }}</a> }</td> }
              </tr>
            }
          </tbody>
        </table></div>
      }
    </section>`,
})
export class BidsTable {
  bids = input.required<readonly SupervisionBid[]>();
  heading = input('العروض');
  currency = input<number | null>(null);
  /** سجل الاستلام: وقته ومن سلّمه والتأمين الأولي */
  register = input(false, { transform: booleanAttribute });
  guaranteeRequired = input(0);
  canAdd = input(false);
  add = output<void>();

  can = inject(SupervisionAccess).can;
  evaluable = (b: SupervisionBid) => b.canEvaluateDocuments || b.canEvaluateTechnical;
  /** قُيّم مغلف المرحلة الجارية */
  evaluated = (b: SupervisionBid) =>
    b.canEvaluateDocuments ? b.docsScore !== null : b.technicalScore !== null;
  shows = computed(() => {
    const any = (has: (b: SupervisionBid) => boolean) => this.bids().some(has);
    return {
      docs: any((b) => b.docsScore !== null),
      technical: any((b) => b.technicalScore !== null),
      evaluate: any(this.evaluable),
    };
  });
}
