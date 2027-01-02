import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { SupervisionChangesService } from '../../data-access/supervision-changes.service';
import {
  SupervisionContract,
  SupervisionContractChange,
} from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { AmountPipe } from '../../utils/supervision-format';
import { AcceptanceListFrame } from '../acceptance/acceptance-list';
import { SupervisionChip } from '../common/supervision-chip';
import { ChangeFormDialog } from './change-form-dialog';

/** أوامر التغيير: كلها، أو أوامر عقد بعينه */
@Component({
  selector: 'app-changes-list',
  imports: [
    DatePipe,
    RouterLink,
    AmountPipe,
    AcceptanceListFrame,
    SupervisionChip,
    ChangeFormDialog,
  ],
  template: `
    @if (contract()?.canAddChange) { <div class="header-actions"><button type="button" class="btn" (click)="adding.set(true)">+ أمر تغيير</button></div> }
    <app-acceptance-list [source]="source" empty="لا أوامر تغيير بعد" hint="زيادة أو نقص في بنود العقد، أو بند جديد، أو تمديد، أو أيام تأخير مبررة. يسري على العقد بآخر توقيع.">
      <table>
        <thead><tr><th>الأمر</th><th>المشروع والعقد</th><th>التاريخ</th><th>جهة الطلب</th><th>أثر القيمة</th><th>الأيام</th><th>الملحق</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a>@if (d.paperNumber) { <span class="sub">رقم الورقة {{ d.paperNumber }}</span> }</td>
              <td class="wrap">{{ d.projectName }}<span class="sub">{{ d.contract?.title }}</span></td>
              <td class="nowrap">{{ d.documentDate | date: 'yyyy/MM/dd' }}</td>
              <td>{{ r.requestedByName }}</td>
              <td class="num nowrap">@if (r.valueChange) { <bdi dir="ltr">{{ r.valueChange > 0 ? '+' : '−' }}</bdi>{{ abs(r.valueChange) | amount: r.currency }} } @else { — }</td>
              <td class="nowrap">@if (r.extensionDays) { تمديد {{ days(abs(r.extensionDays)) }} } @else if (r.justifiedDays) { مبررة {{ days(r.justifiedDays) }} } @else { — }</td>
              <td class="nowrap">@if (r.annex; as a) { <span class="mono">{{ a.number }}</span><span class="sub">{{ a.statusName }}</span> } @else { — }</td>
              <td><app-supervision-chip kind="document" [status]="d.status" [name]="d.statusName" /></td>
            </tr>
          }
        </tbody>
      </table>
    </app-acceptance-list>
    @if (adding()) { <app-change-form-dialog [contract]="contract()" (saved)="added($event)" (closed)="adding.set(false)" /> }`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class ChangesList {
  private router = inject(Router);
  contract = input<SupervisionContract | null>(null);

  source = new AcceptanceList<SupervisionContractChange>(inject(SupervisionChangesService), () => ({
    contractId: this.contract()?.id ?? null,
  }));
  adding = signal(false);
  link = documentLink;
  days = daysAr;
  abs = Math.abs;

  added(change: SupervisionContractChange) {
    this.adding.set(false);
    void this.router.navigate(documentLink(change.document));
  }
}
