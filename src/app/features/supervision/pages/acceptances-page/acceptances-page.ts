import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { QualityReportsList } from '../../components/acceptance/quality-reports-list';
import { PageTabs } from '../../components/common/page-tabs';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** وثائق استلام كل العقود، لكل نوع تبويب بصلاحيته. وخطوات العقد الواحد في صفحته */
@Component({
  selector: 'app-acceptances-page',
  imports: [RouterLink, PageHeader, PageTabs, QualityReportsList],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="الاستلام" subtitle="من تقارير اللجان ومطابقاتها إلى محضري الاستلام وتقييم المقاول">
        @if (tab() === 'quality' && can().createQuality) { <a class="btn" routerLink="/supervision/quality-reports/new">+ تقرير جودة</a> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('quality') { <app-quality-reports-list /> }
      }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class AcceptancesPage {
  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => {
    const can = this.can();
    return [...(can.viewQuality ? [{ id: 'quality', label: 'تقارير الجودة' }] : [])];
  });
  tab = activeTab(this.tabs);
}
