import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SupervisionAcceptancesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionAcceptance } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { ACCEPTANCE_KINDS, documentLink } from '../../utils/document-kinds';
import { SupervisionChip } from '../common/supervision-chip';
import { AcceptanceListFrame } from './acceptance-list';

/** محاضر الاستلام المؤقت والنهائي في كل العقود */
@Component({
  selector: 'app-acceptance-records-list',
  imports: [DatePipe, RouterLink, AcceptanceListFrame, SupervisionChip],
  template: `
    <app-acceptance-list [source]="source" [kinds]="kinds()" empty="لا محاضر استلام بعد" hint="يُكتب محضر الاستلام المؤقت بعد انتهاء الأعمال، والنهائي بعد انتهاء الضمان. ويسبق كلاً منهما قرار تشكيل لجنته.">
      <table>
        <thead><tr><th>المحضر</th><th>المشروع والعقد</th><th>يوم الكشف</th><th>قرار اللجنة</th><th>الضمان</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a><span class="sub">{{ d.kindName }}</span></td>
              <td class="wrap">{{ d.projectName }}<span class="sub">{{ d.contract?.title }}</span></td>
              <td class="nowrap">{{ r.inspectionDate | date:'yyyy/MM/dd' }}</td>
              <td><app-supervision-chip kind="acceptance" [status]="r.result" [name]="r.resultName" /></td>
              <td class="nowrap">@if (r.warrantyEnd) { {{ r.warrantyEnd | date:'yyyy/MM/dd' }}<span class="sub">من {{ r.warrantyStart | date:'yyyy/MM/dd' }}</span> } @else { — }</td>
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
export class AcceptanceRecordsList {
  private allKinds = inject(SupervisionLookupsService).enum('documentKind');
  kinds = computed(() => this.allKinds().filter((k) => ACCEPTANCE_KINDS.includes(k.value)));
  source = new AcceptanceList<SupervisionAcceptance>(inject(SupervisionAcceptancesService));
  link = documentLink;
}
