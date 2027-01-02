import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { WarningFormDialog } from '../../components/changes/warning-form-dialog';
import { SupervisionWarningsService } from '../../data-access/supervision-changes.service';
import { SupervisionWarning } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { deadlineText } from '../../utils/warning-deadline';

/** إنذار مقاول: المخالفة والمطلوب ومهلته */
@Component({
  selector: 'app-warning-page',
  imports: [DatePipe, ActionIcon, AcceptancePage, WarningFormDialog],
  template: `
    <app-acceptance-page section="الإنذارات" [page]="page">
      <ng-container ngProjectAs="[actions]">
        @if (page.record(); as r) {
          @if (r.document.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="!!page.pending()" (click)="editing.set(true)"><app-action-icon kind="edit" /> تعديل</button> }
        }
      </ng-container>
      @if (page.record(); as r) {
        <section class="panel">
          <div class="panel-heading"><h2>الإنذار <span class="count">(رقم {{ r.sequence }} في العقد)</span></h2></div>
          <dl class="facts">
            <div><dt>المخالفة</dt><dd>{{ r.reasonName }}</dd></div>
            <div><dt>المهلة حتى</dt><dd>{{ r.deadline | date: 'yyyy/MM/dd' }}@if (r.daysLeft !== null) { <span class="sub" [class.late]="r.daysLeft < 0">{{ left(r.daysLeft) }}</span> }</dd></div>
            <div class="wide"><dt>المطلوب من المقاول</dt><dd>{{ r.requiredAction }}</dd></div>
            @if (r.document.summary) { <div class="wide"><dt>نص الإنذار</dt><dd>{{ r.document.summary }}</dd></div> }
          </dl>
        </section>
        @if (editing()) { <app-warning-form-dialog [warning]="r" (saved)="saved($event)" (closed)="editing.set(false)" /> }
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class WarningPage {
  page = new AcceptanceRecord<SupervisionWarning>(inject(SupervisionWarningsService));
  editing = signal(false);
  left = deadlineText;

  saved(warning: SupervisionWarning) {
    this.editing.set(false);
    this.page.show(warning);
  }
}
