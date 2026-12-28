import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PageHeader } from '@shared/ui/page-header';
import { PageTabs } from '../../components/common/page-tabs';
import { DocumentFormDialog } from '../../components/documents/document-form-dialog';
import { DocumentsList } from '../../components/documents/documents-list';
import { MaterialFormDialog } from '../../components/materials/material-form-dialog';
import { MaterialsList } from '../../components/materials/materials-list';
import { QuantitiesList } from '../../components/quantities/quantities-list';
import { QuantityFormDialog } from '../../components/quantities/quantity-form-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionDocument } from '../../data-access/supervision.models';
import { documentLink } from '../../utils/document-kinds';
import { PageTab, activeTab } from '../../utils/page-tabs';

/** وثائق كل المشاريع، ومنها محاضر الحصر وتقارير المواد بأعمدتها، وما ينتظر صورته الموقّعة (?tab=scan) */
@Component({
  selector: 'app-documents-page',
  imports: [
    PageHeader,
    PageTabs,
    DocumentFormDialog,
    DocumentsList,
    MaterialFormDialog,
    MaterialsList,
    QuantitiesList,
    QuantityFormDialog,
  ],
  template: `
    <div class="page">
      <app-page-header eyebrow="الإشراف الهندسي" heading="الوثائق" subtitle="أوراق الموقع بصورها الموقّعة، من المسودة حتى الأرشيف">
        @if (add(); as label) { <button type="button" class="btn" (click)="adding.set(true)">+ {{ label }}</button> }
      </app-page-header>
      <app-page-tabs [tabs]="tabs()" [active]="tab()" />
      @switch (tab()) {
        @case ('all') { <app-documents-list /> }
        @case ('quantities') { <app-quantities-list /> }
        @case ('materials') { <app-materials-list /> }
        @case ('scan') { <app-documents-list awaitingScan /> }
      }
    </div>
    @if (adding()) {
      @switch (tab()) {
        @case ('quantities') { <app-quantity-form-dialog (saved)="added($event.document)" (closed)="adding.set(false)" /> }
        @case ('materials') { <app-material-form-dialog (saved)="added($event.document)" (closed)="adding.set(false)" /> }
        @default { <app-document-form-dialog (saved)="added($event)" (closed)="adding.set(false)" /> }
      }
    }`,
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
    ...(this.can().viewQuantities ? [{ id: 'quantities', label: 'حصر الكميات' }] : []),
    ...(this.can().viewMaterials ? [{ id: 'materials', label: 'مطابقة المواد' }] : []),
    { id: 'scan', label: 'تنتظر الصورة' },
  ]);
  tab = activeTab(this.tabs);
  adding = signal(false);
  /** زر الإضافة لما يعرضه التبويب؛ فارغ = بلا صلاحية */
  add = computed(() => {
    const can = this.can();
    if (this.tab() === 'quantities') return can.createQuantities ? 'محضر حصر' : '';
    if (this.tab() === 'materials') return can.createMaterials ? 'تقرير مواد' : '';
    return can.createDocument ? 'وثيقة جديدة' : '';
  });

  added(doc: SupervisionDocument) {
    this.adding.set(false);
    this.router.navigate(documentLink(doc));
  }
}
