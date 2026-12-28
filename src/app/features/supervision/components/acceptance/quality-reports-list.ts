import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupervisionQualityService } from '../../data-access/supervision-acceptances.service';
import { SupervisionQualityReport } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { SupervisionChip } from '../common/supervision-chip';
import { AcceptanceListFrame } from './acceptance-list';

/** تقارير لجان الجودة في كل العقود */
@Component({
  selector: 'app-quality-reports-list',
  imports: [DatePipe, RouterLink, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" empty="لا تقارير جودة بعد" hint="تكشف لجنة الجودة على الأعمال بعد انتهائها، وتُفتح ملاحظاتها على العقد.">
      <table>
        <thead><tr><th>التقرير</th><th>المشروع والعقد</th><th>زيارة اللجنة</th><th>التقييم</th><th>الملاحظات</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            @let bad = r.nonConformingCount + r.severeCount;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a>@if (d.paperNumber) { <span class="sub">رقم الورقة {{ d.paperNumber }}</span> }</td>
              <td class="wrap">{{ d.projectName }}<span class="sub">{{ d.contract?.title }}</span></td>
              <td class="nowrap">{{ r.visitedAt | date:'yyyy/MM/dd' }}</td>
              <td class="num">مطابق {{ r.conformingCount + r.conformingWithNotesCount }}@if (bad) { <span class="sub late">غير مطابق {{ bad }}</span> }</td>
              <td class="num">{{ r.findingsCount || '—' }}@if (r.findingsCount) { <span class="sub">أُغلق منها {{ r.closedFindingsCount }}</span> }</td>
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
export class QualityReportsList {
  source = new AcceptanceList<SupervisionQualityReport>(inject(SupervisionQualityService));
  link = documentLink;
}
