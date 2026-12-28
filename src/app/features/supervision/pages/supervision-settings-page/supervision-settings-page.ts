import { Component, computed, inject } from '@angular/core';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { ExecutingBranchesPanel } from '../../components/settings/executing-branches-panel';
import { SupervisionTermsPanel } from '../../components/settings/terms-panel';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** إعدادات الإشراف: الشروط والمهل (تُنسخ إلى العقود الجديدة)، والأفرع التنفيذية. كل تبويب بصلاحية عرضه. */
@Component({
  selector: 'app-supervision-settings-page',
  imports: [PageHeader, PageTabs, ExecutingBranchesPanel, SupervisionTermsPanel],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="إعدادات الإشراف" subtitle="شروط العقود ومهل المتابعة والأفرع التنفيذية" />
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('terms') { <app-supervision-terms-panel /> }
        @case ('executing') { <app-executing-branches-panel /> }
      }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class SupervisionSettingsPage {
  private can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [
    ...(this.can().viewSettings ? [{ id: 'terms', label: 'الشروط والمهل' }] : []),
    ...(this.can().viewExecutingBranches ? [{ id: 'executing', label: 'الأفرع التنفيذية' }] : []),
  ]);
  tab = activeTab(this.tabs);
}
