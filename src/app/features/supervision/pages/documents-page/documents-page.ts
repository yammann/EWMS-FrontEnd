import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { DocumentFormDialog } from '../../components/documents/document-form-dialog';
import { DocumentsList } from '../../components/documents/documents-list';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocument } from '../../data-access/supervision.models';
import { documentLink } from '../../utils/document-kinds';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** وثائق كل المشاريع، وما ينتظر منها صورته الموقّعة (?tab=scan) */
@Component({
  selector: 'app-documents-page',
  imports: [PageHeader, PageTabs, DocumentFormDialog, DocumentsList],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="الوثائق" subtitle="أوراق الموقع بصورها الموقّعة، من المسودة حتى الأرشيف">
        @if (can().createDocument) { <button type="button" class="btn" (click)="adding.set(true)">+ وثيقة جديدة</button> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('all') { <app-documents-list /> }
        @case ('scan') { <app-documents-list awaitingScan /> }
      }
    </div>
    @if (adding()) { <app-document-form-dialog (saved)="added($event)" (closed)="adding.set(false)" /> }`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
  ],
})
export class DocumentsPage {
  private router = inject(Router);

  can = inject(SupervisionAccess).can;
  tabs = computed<PageTab[]>(() => [
    { id: 'all', label: 'الكل' },
    { id: 'scan', label: 'تنتظر الصورة' },
  ]);
  tab = activeTab(this.tabs);
  adding = signal(false);

  added(doc: SupervisionDocument) {
    this.adding.set(false);
    this.router.navigate(documentLink(doc));
  }
}
