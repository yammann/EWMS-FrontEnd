import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { monthsAr } from '@core/utils/arabic-count';
import { ActionIcon } from '@shared/ui/action-icon';
import { Icon } from '@shared/ui/icon';
import { AcceptanceFormDialog } from '../../components/acceptance/acceptance-form-dialog';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { SupervisionAcceptancesService } from '../../data-access/supervision-acceptances.service';
import {
  DocumentKind,
  DocumentStatus,
  SupervisionAcceptance,
} from '../../data-access/supervision.models';
import { acceptanceEffect } from '../../utils/acceptance-effect';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { AmountPipe } from '../../utils/supervision-format';

/**
 * محضر الاستلام المؤقت أو النهائي: كشف اللجنة وقرارها، والضمان، وما يصير إليه العقد حين يُؤرشف. لجنته من قرار تشكيلها.
 */
@Component({
  selector: 'app-acceptance-record-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionIcon,
    Icon,
    AcceptanceFormDialog,
    AcceptancePage,
    SupervisionChip,
    AmountPipe,
  ],
  template: `
    <app-acceptance-page section="محاضر الاستلام" [page]="page" [effect]="effect()">
      <ng-container ngProjectAs="[actions]">
        @if (page.record(); as r) {
          @if (r.document.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="!!page.pending()" (click)="editing.set(true)"><app-action-icon kind="edit" /> تعديل</button> }
        }
      </ng-container>
      @if (page.record(); as r) {
        @let d = r.document;
        <section class="panel">
          <div class="panel-heading"><h2>كشف اللجنة <app-supervision-chip kind="acceptance" [status]="r.result" [name]="r.resultName" /></h2></div>
          @if (d.status !== archived) { <p class="alert alert-info state-note"><app-icon name="info" [size]="16" /><span><strong>حين يُؤرشف:</strong> {{ effect()!.archive }}</span></p> }
          <dl class="facts">
            <div><dt>يوم الكشف</dt><dd>{{ r.inspectionDate | date:'yyyy/MM/dd' }}</dd></div>
            <div><dt>قرار تشكيل اللجنة</dt><dd><a class="mono" [routerLink]="['/supervision/documents', r.committeeDocumentId]">{{ r.committeeNumber }}</a><span class="sub">{{ r.committeeDate | date:'yyyy/MM/dd' }}، {{ r.committeeStatusName }}</span></dd></div>
            <div><dt>كتاب انتهاء الأعمال</dt><dd>@if (r.endOfWorksNumber) { <span class="mono">{{ r.endOfWorksNumber }}</span><span class="sub">{{ r.endOfWorksDate | date:'yyyy/MM/dd' }}</span> } @else { — }</dd></div>
            @if (final()) {
              <div><dt>محضر الاستلام المؤقت</dt><dd>@if (r.provisionalNumber) { <span class="mono">{{ r.provisionalNumber }}</span><span class="sub">{{ r.provisionalDate | date:'yyyy/MM/dd' }}</span> } @else { — }</dd></div>
              <div><dt>كتاب مطالبة المقاول</dt><dd>{{ r.claimNumber || '—' }}@if (r.claimDate) { <span class="sub">{{ r.claimDate | date:'yyyy/MM/dd' }}</span> }</dd></div>
            } @else {
              <div><dt>المقاول أو ممثله</dt><dd>{{ r.contractorSignerName || '—' }}<span class="sub">يوقّع على الورق</span></dd></div>
              <div><dt>مندوب الجهة المالكة</dt><dd>{{ r.ownerDelegateName || '—' }}<span class="sub">يوقّع على الورق</span></dd></div>
              <div><dt>حسومات المخالصات</dt><dd class="num">{{ r.deductionsTotal | amount:r.currency }}<span class="sub">مما كتبته الأقسام مع تواقيعها</span></dd></div>
            }
            @if (r.warrantyEnd) { <div><dt>الضمان</dt><dd>ينتهي {{ r.warrantyEnd | date:'yyyy/MM/dd' }}<span class="sub">من {{ r.warrantyStart | date:'yyyy/MM/dd' }}، ومدته في العقد {{ monthsAr(r.warrantyMonths) }}</span></dd></div> }
            @if (r.committeeNotes) { <div class="wide"><dt>ملاحظات اللجنة</dt><dd class="lines">{{ r.committeeNotes }}</dd></div> }
            @if (d.summary) { <div class="wide"><dt>ملاحظات إضافية</dt><dd>{{ d.summary }}</dd></div> }
          </dl>
        </section>
        @if (editing()) { <app-acceptance-form-dialog [record]="r" (saved)="saved($event)" (closed)="editing.set(false)" /> }
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `.lines { white-space: pre-line; } .panel-heading h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; } .state-note { margin-bottom: 14px; }`,
  ],
})
export class AcceptanceRecordPage {
  readonly archived = DocumentStatus.Archived;
  readonly monthsAr = monthsAr;
  page = new AcceptanceRecord<SupervisionAcceptance>(inject(SupervisionAcceptancesService));
  editing = signal(false);
  final = computed(() => this.page.record()?.document.kind === DocumentKind.FinalAcceptance);
  effect = computed(() => {
    const r = this.page.record();
    return r && acceptanceEffect(r);
  });

  saved(record: SupervisionAcceptance) {
    this.editing.set(false);
    this.page.show(record);
  }
}
