import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { AcceptanceFormDialog } from '../../components/acceptance/acceptance-form-dialog';
import { AcceptanceRecordsList } from '../../components/acceptance/acceptance-records-list';
import { EvaluationsList } from '../../components/acceptance/evaluations-list';
import { HandoverFormDialog } from '../../components/acceptance/handover-form-dialog';
import { HandoversList } from '../../components/acceptance/handovers-list';
import { PenaltiesList } from '../../components/acceptance/penalties-list';
import { PenaltyFormDialog } from '../../components/acceptance/penalty-form-dialog';
import { PriceMatchFormDialog } from '../../components/acceptance/price-match-form-dialog';
import { PriceMatchesList } from '../../components/acceptance/price-matches-list';
import { QualityReportsList } from '../../components/acceptance/quality-reports-list';
import { PageTabs } from '../../components/common/page-tabs';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocument } from '../../data-access/supervision.models';
import { documentLink } from '../../utils/document-kinds';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** وثائق استلام كل العقود، لكل نوع تبويب بصلاحيته. وخطوات العقد الواحد في صفحته */
@Component({
  selector: 'app-acceptances-page',
  imports: [
    RouterLink,
    PageHeader,
    PageTabs,
    AcceptanceFormDialog,
    AcceptanceRecordsList,
    EvaluationsList,
    HandoverFormDialog,
    HandoversList,
    PenaltiesList,
    PenaltyFormDialog,
    PriceMatchFormDialog,
    PriceMatchesList,
    QualityReportsList,
  ],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="الاستلام" subtitle="من تقارير اللجان ومطابقاتها إلى محضري الاستلام وتقييم المقاول">
        @if (tab() === 'records' && can().createAcceptance) { <button type="button" class="btn" (click)="adding.set(true)">+ محضر استلام</button> }
        @if (tab() === 'quality' && can().createQuality) { <a class="btn" routerLink="/supervision/quality-reports/new">+ تقرير جودة</a> }
        @if (tab() === 'prices' && can().createPriceMatch) { <button type="button" class="btn" (click)="adding.set(true)">+ مطابقة كشوف</button> }
        @if (tab() === 'penalties' && can().createPenalty) { <button type="button" class="btn" (click)="adding.set(true)">+ كتاب غرامة</button> }
        @if (tab() === 'handovers' && can().createAcceptance) { <button type="button" class="btn" (click)="adding.set(true)">+ محضر تسليم</button> }
        @if (tab() === 'evaluations' && can().createEvaluation) { <a class="btn" routerLink="/supervision/evaluations/new">+ بطاقة تقييم</a> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('records') { <app-acceptance-records-list /> }
        @case ('quality') { <app-quality-reports-list /> }
        @case ('prices') { <app-price-matches-list /> }
        @case ('penalties') { <app-penalties-list /> }
        @case ('handovers') { <app-handovers-list /> }
        @case ('evaluations') { <app-evaluations-list /> }
      }
      @if (adding()) {
        @switch (tab()) {
          @case ('records') { <app-acceptance-form-dialog (saved)="added($event.document)" (closed)="adding.set(false)" /> }
          @case ('prices') { <app-price-match-form-dialog (saved)="added($event.document)" (closed)="adding.set(false)" /> }
          @case ('penalties') { <app-penalty-form-dialog (saved)="added($event.document)" (closed)="adding.set(false)" /> }
          @case ('handovers') { <app-handover-form-dialog (saved)="added($event.document)" (closed)="adding.set(false)" /> }
        }
      }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class AcceptancesPage {
  private router = inject(Router);

  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => {
    const can = this.can();
    return [
      ...(can.viewAcceptances ? [{ id: 'records', label: 'محاضر الاستلام' }] : []),
      ...(can.viewQuality ? [{ id: 'quality', label: 'تقارير الجودة' }] : []),
      ...(can.viewPriceMatches ? [{ id: 'prices', label: 'مطابقة الكشوف' }] : []),
      ...(can.viewPenalties ? [{ id: 'penalties', label: 'الغرامات' }] : []),
      ...(can.viewAcceptances ? [{ id: 'handovers', label: 'التسليم للاستثمار' }] : []),
      ...(can.viewEvaluations ? [{ id: 'evaluations', label: 'تقييم المقاولين' }] : []),
    ];
  });
  tab = activeTab(this.tabs);
  /** نموذج إضافة نوع التبويب مفتوح */
  adding = signal(false);

  added(doc: SupervisionDocument) {
    this.adding.set(false);
    this.router.navigate(documentLink(doc));
  }
}
