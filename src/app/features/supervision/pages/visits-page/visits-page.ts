import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { FindingsList } from '../../components/findings/findings-list';
import { VisitFormDialog } from '../../components/visits/visit-form-dialog';
import { VisitsList } from '../../components/visits/visits-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionVisit } from '../../data-access/supervision.models';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** زيارات كل المشاريع، وملاحظاتها (?tab=findings) لمن يعرض زيارات الفرع كلها */
@Component({
  selector: 'app-visits-page',
  imports: [PageHeader, PageTabs, FindingsList, VisitFormDialog, VisitsList],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="الزيارات الميدانية" subtitle="تُسجَّل قبل الخروج، وتُدخل نتائجها بعد العودة، وتُرحَّل ملاحظاتها حتى تُغلق">
        @if (can().createVisit) { <button type="button" class="btn" (click)="adding.set(true)">+ زيارة جديدة</button> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('visits') { <app-visits-list /> }
        @case ('findings') { <app-findings-list /> }
      }
    </div>
    @if (adding()) { <app-visit-form-dialog (saved)="added($event)" (closed)="adding.set(false)" /> }`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class VisitsPage {
  private router = inject(Router);

  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [
    { id: 'visits', label: 'الزيارات' },
    ...(this.can().viewAllVisits ? [{ id: 'findings', label: 'الملاحظات' }] : []),
  ]);
  tab = activeTab(this.tabs);
  adding = signal(false);

  added(visit: SupervisionVisit) {
    this.adding.set(false);
    this.router.navigate(['/supervision/visits', visit.document.id]);
  }
}
