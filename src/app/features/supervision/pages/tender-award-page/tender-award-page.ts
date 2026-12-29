import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { ActionIcon } from '@shared/ui/action-icon';
import { AcceptancePage } from '../../components/acceptance/acceptance-page';
import { AwardFormDialog } from '../../components/tenders/award-form-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionTenderAwardsService } from '../../data-access/supervision-tenders.service';
import { SupervisionTenderAward } from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { AmountPipe } from '../../utils/supervision-format';

/** كتاب اعتماد الترسية: الفائز وقيمتها ومدتها أمام عرضه، واحتياطه */
@Component({
  selector: 'app-tender-award-page',
  imports: [DatePipe, RouterLink, ActionIcon, AmountPipe, AcceptancePage, AwardFormDialog],
  template: `
    <app-acceptance-page section="التعاقد / كتب الترسية" [page]="page">
      <ng-container ngProjectAs="[actions]">
        @if (page.record(); as a) {
          @if (a.document.canEdit) { <button type="button" class="btn btn-ghost" [disabled]="!!page.pending()" (click)="editing.set(true)"><app-action-icon kind="edit" /> تعديل</button> }
        }
      </ng-container>
      @if (page.record(); as a) {
        <section class="panel">
          <div class="panel-heading"><h2>الترسية</h2></div>
          <dl class="facts">
            <div><dt>الفائز</dt><dd>@if (can().viewTenders) { <a [routerLink]="['/supervision/bids', a.bidId]">{{ a.winnerName }}</a> } @else { {{ a.winnerName }} }@if (a.winnerCompany) { <span class="sub">{{ a.winnerCompany }}</span> }@if (!a.isRecommended) { <span class="sub soon">غير الموصى به</span> }</dd></div>
            <div><dt>قيمة الترسية</dt><dd class="num">{{ a.value | amount:a.currency }}@if (a.offerPrice !== null && a.offerPrice !== a.value) { <span class="sub">سعر العرض {{ a.offerPrice | amount:a.currency }}</span> }</dd></div>
            <div><dt>مدة التنفيذ</dt><dd>{{ daysAr(a.durationDays) }}@if (a.offerDurationDays !== null && a.offerDurationDays !== a.durationDays) { <span class="sub">في العرض {{ daysAr(a.offerDurationDays) }}</span> }</dd></div>
            <div><dt>الاحتياط</dt><dd>{{ a.reserveName || '—' }}</dd></div>
            <div><dt>محضر الجلسة المالية</dt><dd><a class="mono" [routerLink]="['/supervision/tender-sessions', a.sessionDocumentId]">{{ a.sessionNumber }}</a><span class="sub">{{ a.sessionHeldAt | date:'yyyy/MM/dd HH:mm' }}</span></dd></div>
            @if (a.document.summary) { <div class="wide"><dt>{{ a.isRecommended ? 'ملاحظات' : 'سبب اختيار غير الموصى به' }}</dt><dd>{{ a.document.summary }}</dd></div> }
          </dl>
        </section>
        @if (editing()) { <app-award-form-dialog [award]="a" (saved)="saved($event)" (closed)="editing.set(false)" /> }
      }
    </app-acceptance-page>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class TenderAwardPage {
  page = new AcceptanceRecord<SupervisionTenderAward>(inject(SupervisionTenderAwardsService));
  can = inject(SupervisionAccess).can;
  editing = signal(false);
  daysAr = daysAr;

  saved(award: SupervisionTenderAward) {
    this.editing.set(false);
    this.page.show(award);
  }
}
