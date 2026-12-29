import { Component, computed, inject } from '@angular/core';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { ContractingDashboard } from '../../components/monitoring/contracting-dashboard';
import { WaitingList } from '../../components/monitoring/waiting-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** متابعة قسم التعاقد: لوحته كما هي الآن، وكل ما ينتظر خطوة من أحد (?tab=waiting) */
@Component({
  selector: 'app-monitoring-page',
  imports: [PageHeader, PageTabs, ContractingDashboard, WaitingList],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="متابعة التعاقد" subtitle="أين تقف العمليات والعقود، وما تأخر منها وعند من" />
      <app-page-tabs [tabs]="tabs()" [active]="tab()" [keeps]="['branch']" />
      @switch (tab()) {
        @case ('dashboard') { <app-contracting-dashboard /> }
        @case ('waiting') { <app-waiting-list /> }
      }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class MonitoringPage {
  private can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [
    ...(this.can().viewDashboard
      ? [
          { id: 'dashboard', label: 'اللوحة' },
          { id: 'waiting', label: 'المعاملات المنتظرة' },
        ]
      : []),
  ]);
  tab = activeTab(this.tabs);
}
