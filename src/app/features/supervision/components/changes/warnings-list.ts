import { DatePipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SupervisionWarningsService } from '../../data-access/supervision-changes.service';
import { SupervisionContract, SupervisionWarning } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { documentLink } from '../../utils/document-kinds';
import { deadlineText } from '../../utils/warning-deadline';
import { AcceptanceListFrame } from '../acceptance/acceptance-list';
import { SupervisionChip } from '../common/supervision-chip';
import { WarningFormDialog } from './warning-form-dialog';

/** إنذارات المقاولين: كلها، أو إنذارات عقد أو مقاول بعينه */
@Component({
  selector: 'app-warnings-list',
  imports: [DatePipe, RouterLink, AcceptanceListFrame, SupervisionChip, WarningFormDialog],
  template: `
    @if (contract()?.canAddWarning) { <div class="header-actions"><button type="button" class="btn" (click)="adding.set(true)">+ إنذار</button></div> }
    <app-acceptance-list [source]="source" empty="لا إنذارات" hint="يُوجَّه الإنذار لمقاول عقد موقّع بالمخالفة والمطلوب ومهلته.">
      <table>
        <thead><tr><th>الإنذار</th><th>المقاول والعقد</th><th>التاريخ</th><th>المخالفة</th><th>المهلة</th><th>الحالة</th></tr></thead>
        <tbody>
          @for (r of source.list.rows(); track r.document.id) {
            @let d = r.document;
            <tr>
              <td><a class="number" [routerLink]="link(d)">{{ d.number }}</a>@if (d.paperNumber) { <span class="sub">رقم الورقة {{ d.paperNumber }}</span> }</td>
              <td class="wrap">{{ d.contract?.contractorName }}<span class="sub">{{ d.contract?.title }}</span></td>
              <td class="nowrap">{{ d.documentDate | date: 'yyyy/MM/dd' }}</td>
              <td class="wrap">{{ r.reasonName }}<span class="sub">الإنذار رقم {{ r.sequence }} في العقد</span></td>
              <td class="nowrap">{{ r.deadline | date: 'yyyy/MM/dd' }}@if (r.daysLeft !== null) { <span class="sub" [class.late]="r.daysLeft < 0">{{ left(r.daysLeft) }}</span> }</td>
              <td><app-supervision-chip kind="document" [status]="d.status" [name]="d.statusName" /></td>
            </tr>
          }
        </tbody>
      </table>
    </app-acceptance-list>
    @if (adding()) { <app-warning-form-dialog [contract]="contract()" (saved)="added($event)" (closed)="adding.set(false)" /> }`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class WarningsList {
  private router = inject(Router);
  contract = input<SupervisionContract | null>(null);
  contractorId = input<number | null>(null);

  source = new AcceptanceList<SupervisionWarning>(inject(SupervisionWarningsService), () => ({
    contractId: this.contract()?.id ?? null,
    contractorId: this.contractorId(),
  }));
  adding = signal(false);
  link = documentLink;
  left = deadlineText;

  added(warning: SupervisionWarning) {
    this.adding.set(false);
    void this.router.navigate(documentLink(warning.document));
  }
}
