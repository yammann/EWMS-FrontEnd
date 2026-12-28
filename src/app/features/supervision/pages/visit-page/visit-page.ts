import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { Icon } from '@shared/ui/icon';
import { ReasonDialog } from '@shared/ui/reason-dialog';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { DocumentHeader } from '../../components/documents/document-header';
import { DocumentPeople } from '../../components/documents/document-people';
import { FieldResults } from '../../components/visits/field-results';
import { VisitFormDialog } from '../../components/visits/visit-form-dialog';
import { SupervisionVisitsService } from '../../data-access/supervision-visits.service';
import {
  AttachmentKind,
  SupervisionOwner,
  SupervisionVisit,
} from '../../data-access/supervision.models';
import { linkableFindings } from '../../utils/field-lists';
import { FindingPhotosList } from '../../utils/finding-photos-list';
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
    FieldResults,
    SupervisionAttachments,
    VisitFormDialog,
  ],
  templateUrl: './visit-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class VisitPage {
  private service = inject(SupervisionVisitsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);
  private attachments = viewChild(SupervisionAttachments);

  owner = SupervisionOwner.Document;
  editing = signal(false);
  cancelling = signal(false);

  photos = new FindingPhotosList();
  page = new RecordPage<SupervisionVisit>({
    fetch: (id) => this.service.get(id),
    keys: (id, visit) => [
      `SupervisionDocument:${id}`,
      ...(visit?.document.contract ? [`SupervisionContract:${visit.document.contract.id}`] : []),
    ],
    loaded: (visit) => this.photos.load(visit.document.id),
  });
  chip = computed(() => {
    const v = this.page.record();
    return v && ({ kind: 'visit', status: v.state, name: v.stateName } as const);
  });
  linkable = computed(() => {
    const v = this.page.record();
    return v ? linkableFindings(v) : [];
  });
  /** بعد إدخال النتائج يُنتظر رفع صورة الورقة الموقّعة، وقبلها الصور الميدانية */
  nextAttachment = computed(() => {
    const d = this.page.record()?.document;
    return d?.resultsEntered && !d.hasSignedScan
      ? AttachmentKind.SignedScan
      : AttachmentKind.FieldPhoto;
  });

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
}
