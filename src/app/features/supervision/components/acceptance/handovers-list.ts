import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupervisionHandoversService } from '../../data-access/supervision-acceptances.service';
import { SupervisionInvestmentHandover } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { SupervisionChip } from '../common/supervision-chip';
import { AcceptanceListFrame } from './acceptance-list';

/** محاضر تسليم الأعمال للاستثمار في كل العقود */
@Component({
  selector: 'app-handovers-list',
  imports: [DatePipe, RouterLink, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" empty="لا محاضر تسليم بعد" hint="تُسلَّم أعمال العقد للاستثمار على مراحل أو مرة واحدة، ولكل تسليم محضر.">
      <table>
        <thead><tr><th>المحضر</th><th>المشروع والعقد</th><th>التاريخ</th><th>التسليم</th><th>المستلم</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a>@if (d.paperNumber) { <span class="sub">رقم الورقة {{ d.paperNumber }}</span> }</td>
              <td class="wrap">{{ d.projectName }}<span class="sub">{{ d.contract?.title }}</span></td>
              <td class="nowrap">{{ d.documentDate | date:'yyyy/MM/dd' }}</td>
              <td>{{ r.isFinal ? 'نهائي' : 'مرحلي' }}</td>
              <td class="wrap">{{ r.receiverName || '—' }}@if (r.receiverTitle) { <span class="sub">{{ r.receiverTitle }}</span> }</td>
              <td><app-supervision-chip kind="document" [status]="d.status" [name]="d.statusName" /></td>
            </tr>
          }
        </tbody>
      </table>
    </app-acceptance-list>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class HandoversList {
  source = new AcceptanceList<SupervisionInvestmentHandover>(inject(SupervisionHandoversService));
  link = documentLink;
}
