import { Component, computed, inject, signal } from '@angular/core';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { HandoverFormDialog } from '../../components/acceptance/handover-form-dialog';
import { SupervisionHandoversService } from '../../data-access/supervision-acceptances.service';
import { SupervisionInvestmentHandover } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';

/** محضر تسليم للاستثمار: الأعمال المسلَّمة وحالتها، ومن سلّمها ومن استلمها. تُرفع صورته الموقّعة قبل أرشفته */
@Component({
  selector: 'app-investment-handover-page',
  imports: [ActionIcon, AcceptancePage, HandoverFormDialog],
  template: `
    <app-acceptance-page section="التسليم للاستثمار" [page]="page">
      <ng-container ngProjectAs="[actions]">
        @if (page.record()?.document?.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="!!page.pending()" (click)="editing.set(true)"><app-action-icon kind="edit" /> تعديل</button> }
      </ng-container>
      @if (page.record(); as r) {
        <section class="panel">
          <div class="panel-heading"><h2>{{ r.isFinal ? 'تسليم نهائي' : 'تسليم مرحلي' }}</h2></div>
          <dl class="facts">
            <div class="wide"><dt>الأعمال المسلَّمة</dt><dd><ol class="works">@for (work of works(); track $index) { <li>{{ work }}</li> }</ol></dd></div>
            @if (r.condition) { <div class="wide"><dt>حالة الأعمال والملاحظات</dt><dd class="lines">{{ r.condition }}</dd></div> }
            <div><dt>المسلّم</dt><dd>{{ r.delivererName || '—' }}<span class="sub">{{ r.delivererTitle || 'يوقّع على الورق' }}</span></dd></div>
            <div><dt>المستلم</dt><dd>{{ r.receiverName || '—' }}<span class="sub">{{ r.receiverTitle || 'يوقّع على الورق' }}</span></dd></div>
            @if (r.document.summary) { <div class="wide"><dt>ملاحظات إضافية</dt><dd>{{ r.document.summary }}</dd></div> }
          </dl>
        </section>
        @if (editing()) { <app-handover-form-dialog [record]="r" (saved)="saved($event)" (closed)="editing.set(false)" /> }
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `.lines { white-space: pre-line; } .works { display: grid; gap: 4px; margin: 0; padding-inline-start: 1.4em; }`,
  ],
})
export class InvestmentHandoverPage {
  page = new AcceptanceRecord<SupervisionInvestmentHandover>(inject(SupervisionHandoversService));
  editing = signal(false);
  works = computed(
    () =>
      this.page
        .record()
        ?.works.split('\n')
        .map((line) => line.trim())
        .filter(Boolean) ?? [],
  );

  saved(record: SupervisionInvestmentHandover) {
    this.editing.set(false);
    this.page.show(record);
  }
}
