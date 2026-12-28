import { Component, inject, signal } from '@angular/core';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { PenaltyCalculation } from '../../components/acceptance/penalty-calculation';
import { PenaltyFormDialog } from '../../components/acceptance/penalty-form-dialog';
import { SupervisionPenaltiesService } from '../../data-access/supervision-acceptances.service';
import { SupervisionPenalty } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';

/** كتاب غرامة التأخير: حسابه كاملاً كما يُكتب. تتجمّد أرقامه عند الإرسال للتوقيع */
@Component({
  selector: 'app-penalty-page',
  imports: [ActionIcon, AcceptancePage, PenaltyCalculation, PenaltyFormDialog],
  template: `
    <app-acceptance-page section="الغرامات" [page]="page">
      <ng-container ngProjectAs="[actions]">
        @if (page.record(); as r) {
          @if (r.document.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="!!page.pending()" (click)="editing.set(true)"><app-action-icon kind="edit" /> تعديل</button> }
        }
      </ng-container>
      @if (page.record(); as r) {
        <section class="panel">
          <div class="panel-heading"><h2>حساب الغرامة</h2></div>
          <app-penalty-calculation [calculation]="r" />
          @if (r.document.summary) { <dl class="facts notes"><div class="wide"><dt>ملاحظات الكتاب</dt><dd>{{ r.document.summary }}</dd></div></dl> }
        </section>
        @if (editing()) { <app-penalty-form-dialog [penalty]="r" (saved)="saved($event)" (closed)="editing.set(false)" /> }
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`.notes { margin-top: 18px; }`],
})
export class PenaltyPage {
  page = new AcceptanceRecord<SupervisionPenalty>(inject(SupervisionPenaltiesService));
  editing = signal(false);

  saved(penalty: SupervisionPenalty) {
    this.editing.set(false);
    this.page.show(penalty);
  }
}
