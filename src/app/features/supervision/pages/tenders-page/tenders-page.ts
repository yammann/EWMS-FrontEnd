import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { AwardsList } from '../../components/tenders/awards-list';
import { ComplaintsList } from '../../components/tenders/complaints-list';
import { SessionsList } from '../../components/tenders/sessions-list';
import { TendersList } from '../../components/tenders/tenders-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** عمليات تعاقد كل المشاريع، ومحاضر فضها وكتب ترسيتها وتظلماتها */
@Component({
  selector: 'app-tenders-page',
  imports: [
    RouterLink,
    PageHeader,
    PageTabs,
    AwardsList,
    ComplaintsList,
    SessionsList,
    TendersList,
  ],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="التعاقد" subtitle="من طلب التعاقد وإعلانه واستلام العروض حتى الترسية وإنشاء العقد">
        @if (can().createTender) { <a class="btn" routerLink="/supervision/tenders/new">+ طلب تعاقد</a> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" [keeps]="['branch']" />
      @switch (tab()) {
        @case ('tenders') { <app-tenders-list /> }
        @case ('sessions') { <app-sessions-list /> }
        @case ('awards') { <app-awards-list /> }
        @case ('complaints') { <app-complaints-list /> }
      }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class TendersPage {
  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [
    { id: 'tenders', label: 'العمليات' },
    { id: 'sessions', label: 'محاضر الفض' },
    { id: 'awards', label: 'كتب الترسية' },
    { id: 'complaints', label: 'التظلمات' },
  ]);
  tab = activeTab(this.tabs);
}
