import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { orEmpty } from '@core/http/or-empty';
import { daysAr } from '@core/utils/arabic-count';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { ReasonDialog } from '@shared/ui/reason-dialog';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { SupervisionChip } from '../../components/common/supervision-chip';
import { DocumentHeader } from '../../components/documents/document-header';
import { DocumentPeople } from '../../components/documents/document-people';
import { FindingPhotos } from '../../components/findings/finding-photos';
import { VisitFormDialog } from '../../components/visits/visit-form-dialog';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionRecordsService } from '../../data-access/supervision-records.service';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  AttachmentKind,
  SupervisionAttachment,
  SupervisionOwner,
  SupervisionVisit,
} from '../../data-access/supervision.models';
import { RecordPage } from '../../utils/record-page';
import { PercentPipe } from '../../utils/supervision-format';

/**
 * الزيارة: موعدها ومن يخرج إليها، ثم نتائجها كما في ورقتها (الأعمال، الفحوص، الملاحظات الجديدة، متابعة السابقة،
 * التوصيات)، وصور كل ملاحظة تحتها، ثم مرفقاتها.
 */
@Component({
  selector: 'app-visit-page',
  imports: [
    DatePipe,
    RouterLink,
    ActionIcon,
    Alert,
    DeleteActionContent,
    EmptyState,
    Icon,
    ReasonDialog,
    PercentPipe,
    DocumentHeader,
    DocumentPeople,
    FindingPhotos,
    SupervisionAttachments,
    SupervisionChip,
    VisitFormDialog,
  ],
  templateUrl: './visit-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [
    `
    .findings { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
    .findings li { display: grid; gap: 8px; padding: 14px; border-radius: var(--radius-sm); background: var(--fill); }
    .finding-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
    .findings p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
  `,
  ],
})
export class VisitPage {
  private service = inject(SupervisionVisitsService);
  private records = inject(SupervisionRecordsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);
  private attachments = viewChild(SupervisionAttachments);

  can = inject(SupervisionAccess).can;
  owner = SupervisionOwner.Document;
  daysAr = daysAr;
  editing = signal(false);
  cancelling = signal(false);
  private photos = signal<SupervisionAttachment[]>([]);

  page = new RecordPage<SupervisionVisit>({
    fetch: (id) => this.service.get(id),
    keys: (id, visit) => [
      `SupervisionDocument:${id}`,
      ...(visit?.document.contract ? [`SupervisionContract:${visit.document.contract.id}`] : []),
    ],
    loaded: () => this.loadPhotos(),
  });
  chip = computed(() => {
    const v = this.page.record();
    return v && ({ kind: 'visit', status: v.state, name: v.stateName } as const);
  });
  /** ما تُربط به صور الزيارة: ما فُتح فيها، وما تابعته أو يُنتظر أن تتابعه */
  linkable = computed(() => {
    const v = this.page.record();
    if (!v) return [];
    return [
      ...v.findings,
      ...v.followUps.map((f) => ({
        id: f.findingId,
        refNumber: f.refNumber,
        description: f.description,
      })),
      ...v.pendingFindings,
    ].sort((a, b) => a.refNumber - b.refNumber);
  });
  /** بعد إدخال النتائج يُنتظر رفع صورة الورقة الموقّعة، وقبلها الصور الميدانية */
  nextAttachment = computed(() => {
    const d = this.page.record()?.document;
    return d?.resultsEntered && !d.hasSignedScan
      ? AttachmentKind.SignedScan
      : AttachmentKind.FieldPhoto;
  });

  photosOf(findingId: number) {
    return this.photos().filter((p) => p.findingId === findingId);
  }

  photoAdded() {
    this.attachments()?.reload();
    this.page.load();
  }

  planned(visit: SupervisionVisit) {
    this.editing.set(false);
    this.page.show(visit);
  }

  askCancel() {
    this.page.actionError.set('');
    this.cancelling.set(true);
  }

  cancel(visit: SupervisionVisit, reason: string) {
    this.page.act(
      'cancel',
      this.service.cancel(visit.document.id, { reason, rowVersion: visit.document.rowVersion }),
      'أُلغيت الزيارة',
      (cancelled) => {
        this.cancelling.set(false);
        this.page.show(cancelled);
      },
    );
  }

  async remove(visit: SupervisionVisit) {
    const sure = await this.confirm.ask(
      `حذف الزيارة ${visit.document.number} وما فتحته من ملاحظات؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف الزيارة',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(visit.document.id),
        'حُذفت الزيارة',
        () => this.router.navigate(['/supervision/visits']),
        'delete',
      );
  }

  private loadPhotos() {
    this.records
      .attachments(SupervisionOwner.Document, this.page.id())
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.photos.set(list.filter((a) => a.findingId)));
  }
}
