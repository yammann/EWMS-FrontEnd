import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { SupervisionPenaltiesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionPenalty } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { AmountPipe, PercentPipe } from '../../utils/supervision-format';
import { SupervisionChip } from '../common/supervision-chip';
import { AcceptanceListFrame } from './acceptance-list';

/** كتب غرامات التأخير في كل العقود */
@Component({
  selector: 'app-penalties-list',
  imports: [DatePipe, RouterLink, AmountPipe, PercentPipe, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" empty="لا كتب غرامات بعد" hint="يُكتب كتاب واحد لكل عقد انتهت أعماله متأخرة أو فُسخ، وتُحسب غرامته من تواريخه وشروطه.">
      <table>
        <thead><tr><th>الكتاب</th><th>المشروع والعقد</th><th>التاريخ</th><th>التأخير</th><th>النسبة</th><th>الغرامة</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a>@if (d.paperNumber) { <span class="sub">رقم الورقة {{ d.paperNumber }}</span> }</td>
              <td class="wrap">{{ d.projectName }}<span class="sub">{{ d.contract?.title }}</span></td>
              <td class="nowrap">{{ d.documentDate | date:'yyyy/MM/dd' }}</td>
              <td class="nowrap">{{ days(r.effectiveDays) }}</td>
              <td class="num">{{ r.appliedPercent | percent:4 }}@if (r.isCapped) { <span class="sub late">بلغت السقف</span> }</td>
              <td class="num nowrap">{{ r.amount | amount:r.currency }}</td>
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
export class PenaltiesList {
  source = new AcceptanceList<SupervisionPenalty>(inject(SupervisionPenaltiesService));
  link = documentLink;
  days = daysAr;
}
