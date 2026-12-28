import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupervisionPriceMatchesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionPriceMatch } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { NetPipe } from '../../utils/net-adjustment';
import { SupervisionChip } from '../common/supervision-chip';
import { AcceptanceListFrame } from './acceptance-list';

/** مطابقات الكميات والكشوف المالية في كل العقود */
@Component({
  selector: 'app-price-matches-list',
  imports: [DatePipe, RouterLink, NetPipe, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" empty="لا مطابقات بعد" hint="تقارن المطابقة كميات الكشوف المالية بالكميات المعتمدة ميدانياً، فيُعرف ما يُحسم من المقاول وما يُضاف له.">
      <table>
        <thead><tr><th>المطابقة</th><th>المشروع والعقد</th><th>التاريخ</th><th>تقرير الكميات</th><th>الفروق</th><th>الصافي</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a>@if (d.paperNumber) { <span class="sub">رقم الورقة {{ d.paperNumber }}</span> }</td>
              <td class="wrap">{{ d.projectName }}<span class="sub">{{ d.contract?.title }}</span></td>
              <td class="nowrap">{{ d.documentDate | date:'yyyy/MM/dd' }}</td>
              <td><span class="mono">{{ r.quantityReportNumber }}</span><span class="sub">حتى {{ r.measuredTo | date:'yyyy/MM/dd' }}</span></td>
              <td class="num">{{ r.differencesCount || '—' }}<span class="sub">من {{ r.linesCount }} بنداً</span></td>
              <td class="nowrap">{{ r.net | net:r.currency }}</td>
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
export class PriceMatchesList {
  source = new AcceptanceList<SupervisionPriceMatch>(inject(SupervisionPriceMatchesService));
  link = documentLink;
}
