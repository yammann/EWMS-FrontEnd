import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { SupervisionTenderAwardsService } from '../../data-access/supervision-tenders.service';
import { SupervisionTenderAward } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { AmountPipe } from '../../utils/supervision-format';
import { AcceptanceListFrame } from '../acceptance/acceptance-list';
import { SupervisionChip } from '../common/supervision-chip';

/** كتب اعتماد الترسية في كل عمليات التعاقد */
@Component({
  selector: 'app-awards-list',
  imports: [DatePipe, RouterLink, AmountPipe, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" empty="لا كتب ترسية بعد" hint="يُكتب كتاب الترسية من صفحة العملية، بعد اعتماد محضر جلستها المالية.">
      <table>
        <thead><tr><th>الكتاب</th><th>العملية والمشروع</th><th>الفائز</th><th>القيمة</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a><span class="sub">{{ d.documentDate | date:'yyyy/MM/dd' }}</span></td>
              <td class="wrap">{{ d.tender?.title }}<span class="sub">{{ d.projectName }}</span></td>
              <td class="wrap">{{ r.winnerName }}@if (!r.isRecommended) { <span class="sub soon">غير الموصى به</span> }</td>
              <td class="num nowrap">{{ r.value | amount:r.currency }}<span class="sub">{{ daysAr(r.durationDays) }}</span></td>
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
export class AwardsList {
  source = new AcceptanceList<SupervisionTenderAward>(inject(SupervisionTenderAwardsService));
  link = documentLink;
  daysAr = daysAr;
}
