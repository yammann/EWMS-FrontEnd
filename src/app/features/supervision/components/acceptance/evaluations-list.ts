import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupervisionEvaluationsService } from '../../data-access/supervision-acceptances.service';
import { SupervisionEvaluation } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { PercentPipe } from '../../utils/supervision-format';
import { SupervisionChip } from '../common/supervision-chip';
import { AcceptanceListFrame } from './acceptance-list';

/** بطاقات تقييم المقاولين في كل العقود */
@Component({
  selector: 'app-evaluations-list',
  imports: [DatePipe, RouterLink, PercentPipe, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" empty="لا بطاقات تقييم بعد" hint="يُقيَّم المقاول على عقده ببنود البطاقة، ويظهر تصنيفه في صفحته بعد أرشفتها.">
      <table>
        <thead><tr><th>البطاقة</th><th>المقاول والعقد</th><th>التاريخ</th><th>النتيجة</th><th>التوصية</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a></td>
              <td class="wrap">{{ d.contract?.contractorName }}<span class="sub">{{ d.contract?.title }}، {{ d.projectName }}</span></td>
              <td class="nowrap">{{ d.documentDate | date:'yyyy/MM/dd' }}</td>
              <td class="nowrap">@if (r.gradeName) { {{ r.gradeName }}<span class="sub num">{{ r.percent | percent:2 }}</span> } @else { <span class="muted">{{ r.scoredCount }} من {{ r.criteriaCount }} بنداً</span> }</td>
              <td>{{ r.recommendationName }}</td>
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
export class EvaluationsList {
  source = new AcceptanceList<SupervisionEvaluation>(inject(SupervisionEvaluationsService));
  link = documentLink;
}
