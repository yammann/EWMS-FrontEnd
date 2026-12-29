import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { TendersList } from '../../components/tenders/tenders-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** عمليات تعاقد كل المشاريع */
@Component({
  selector: 'app-tenders-page',
  imports: [RouterLink, PageHeader, PageTabs, TendersList],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="التعاقد" subtitle="من طلب التعاقد وإعلانه واستلام العروض حتى الترسية وإنشاء العقد">
        @if (can().createTender) { <a class="btn" routerLink="/supervision/tenders/new">+ طلب تعاقد</a> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('tenders') { <app-tenders-list /> }
      }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class TendersPage {
  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [{ id: 'tenders', label: 'العمليات' }]);
  tab = activeTab(this.tabs);
}
