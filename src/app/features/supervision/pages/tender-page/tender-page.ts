import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { daysAr } from '@core/utils/arabic-count';
import { saveBlob } from '@core/utils/download';
import { Pagination } from '@core/utils/pagination';
import { ActionButton } from '@shared/ui/action-button';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { Pager } from '@shared/ui/pager';
import { PageTabs } from '../../components/common/page-tabs';
import { StepTrack } from '../../components/common/step-track';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { SupervisionTermsFacts } from '../../components/common/terms-facts';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionTendersService } from '../../data-access/supervision-tenders.service';
import {
  SupervisionOwner,
  SupervisionTender,
  SupervisionTenderItem,
  TenderPhase,
} from '../../data-access/supervision.models';
import { PageTab, activeTab } from '../../utils/page-tabs';
import { RecordPage } from '../../utils/record-page';
import { AmountPipe, PercentPipe, QuantityPipe } from '../../utils/supervision-format';
import { hasDocuments, hasTechnical, tenderSteps } from '../../utils/tender-steps';

/** عملية تعاقد واحدة: أين وصلت في مسارها، وما طُلب وشروطه وبنوده ومعاييره */
@Component({
  selector: 'app-tender-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionButton,
    ActionIcon,
    Alert,
    DeleteActionContent,
    EmptyState,
    Icon,
    Pager,
    AmountPipe,
    PercentPipe,
    QuantityPipe,
    PageTabs,
    StepTrack,
    SupervisionAttachments,
    SupervisionChip,
    SupervisionTermsFacts,
  ],
  templateUrl: './tender-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`.description { min-width: 220px; white-space: pre-line; overflow-wrap: anywhere; }`],
})
export class TenderPage {
  private service = inject(SupervisionTendersService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);

  can = inject(SupervisionAccess).can;
  owner = SupervisionOwner.Tender;
  daysAr = daysAr;

  page = new RecordPage<SupervisionTender>({
    fetch: (id) => this.service.get(id),
    keys: (id) => [`SupervisionTender:${id}`],
  });
  items = new Pagination<SupervisionTenderItem>(() => this.page.record()?.items ?? [], {
    size: 25,
  });
  steps = computed(() => {
    const t = this.page.record();
    return t ? tenderSteps(t) : [];
  });
  priced = computed(() => this.items.items().some((i) => i.estimatedUnitPrice !== null));
  /** معايير كل مرحلة في مسار العملية، وحد نجاحها */
  cards = computed(() => {
    const t = this.page.record();
    if (!t) return [];
    const card = (phase: number, heading: string, pass: number | null) => {
      const rows = t.criteria.filter((c) => c.phase === phase);
      return { heading, pass, rows, total: rows.reduce((sum, c) => sum + c.maxScore, 0) };
    };
    return [
      ...(hasDocuments(t.path)
        ? [card(TenderPhase.Documents, 'معايير الوثائق', t.docsPassScore)]
        : []),
      ...(hasTechnical(t.path)
        ? [card(TenderPhase.Technical, 'المعايير الفنية', t.technicalPassScore)]
        : []),
    ];
  });

  tabs = computed<PageTab[]>(() => {
    const t = this.page.record();
    if (!t) return [];
    return [
      { id: 'data', label: 'البيانات' },
      { id: 'items', label: 'البنود' },
      ...(hasDocuments(t.path) ? [{ id: 'criteria', label: 'المعايير' }] : []),
      { id: 'attachments', label: 'المرفقات' },
    ];
  });
  tab = activeTab(this.tabs);

  exportItems(t: SupervisionTender) {
    this.page.act(
      'export',
      this.service.exportItems(t.id),
      'نُزّل ملف البنود',
      (blob) => saveBlob(blob, `بنود-${t.number}.xlsx`),
      'download',
    );
  }

  async remove(t: SupervisionTender) {
    const sure = await this.confirm.ask(
      `حذف طلب التعاقد «${t.title}»؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف طلب التعاقد',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(t.id),
        'حُذف طلب التعاقد',
        () => this.router.navigate(['/supervision/tenders']),
        'delete',
      );
  }
}
