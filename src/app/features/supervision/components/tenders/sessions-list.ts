import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupervisionTenderSessionsService } from '../../data-access/supervision-tenders.service';
import { SupervisionTenderSession, TenderPhase } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { AcceptanceListFrame } from '../acceptance/acceptance-list';
import { SupervisionChip } from '../common/supervision-chip';

/** محاضر جلسات الفض في كل عمليات التعاقد */
@Component({
  selector: 'app-sessions-list',
  imports: [DatePipe, RouterLink, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" empty="لا محاضر فض بعد" hint="يُكتب محضر لكل جلسة من صفحة العملية، بعد فتح عروضها وتقييمها.">
      <table>
        <thead><tr><th>المحضر</th><th>العملية والمشروع</th><th>الجلسة</th><th>التوصية</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a>@if (d.paperNumber) { <span class="sub">رقم الورقة {{ d.paperNumber }}</span> }</td>
              <td class="wrap">{{ d.tender?.title }}<span class="sub">{{ d.projectName }}</span></td>
              <td class="nowrap">{{ r.phaseName }}<span class="sub">{{ r.heldAt | date:'yyyy/MM/dd HH:mm' }}</span></td>
              <td class="wrap">@if (r.phase !== financial) { — } @else { {{ r.recommendedName ?? (d.summary ? 'إعلان الفشل' : 'لم تُحدَّد') }} }</td>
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
export class SessionsList {
  source = new AcceptanceList<SupervisionTenderSession>(inject(SupervisionTenderSessionsService));
  link = documentLink;
  readonly financial = TenderPhase.Financial;
}
