import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { ContractsList } from '../../components/contracts/contracts-list';
import { GuaranteesList } from '../../components/guarantees/guarantees-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** عقود كل المشاريع، وتأميناتها (?tab=guarantees) */
@Component({
  selector: 'app-contracts-page',
  imports: [RouterLink, PageHeader, PageTabs, ContractsList, GuaranteesList],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="العقود" subtitle="من إعداد العقد وتوقيعه حتى انتهاء أعماله، وتأميناته">
        @if (can().createContract && can().viewContracts) { <a class="btn" routerLink="/supervision/contracts/new">+ عقد جديد</a> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" [keeps]="['branch']" />
      @switch (tab()) {
        @case ('contracts') { <app-contracts-list /> }
        @case ('guarantees') { <app-guarantees-list /> }
      }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class ContractsPage {
  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [
    ...(this.can().viewContracts ? [{ id: 'contracts', label: 'العقود' }] : []),
    ...(this.can().viewGuarantees ? [{ id: 'guarantees', label: 'الكفالات' }] : []),
  ]);
  tab = activeTab(this.tabs);
}
