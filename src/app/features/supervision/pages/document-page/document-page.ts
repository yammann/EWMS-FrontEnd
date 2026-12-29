import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import { SupervisionAttachments } from '../../components/common/supervision-attachments';
import { DocumentFormDialog } from '../../components/documents/document-form-dialog';
import { DocumentHeader } from '../../components/documents/document-header';
import { DocumentPeople } from '../../components/documents/document-people';
import { SupervisionDocumentsService } from '../../data-access/supervision-documents.service';
import {
  AttachmentKind,
  DocumentKind,
  SupervisionDocument,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { GENERAL_KINDS, documentLink } from '../../utils/document-kinds';
import { RecordPage } from '../../utils/record-page';

/**
 * وثيقة يكفيها رأسها. وهي أيضاً وجهة الإشعارات التي لا تحمل نوع الوثيقة (/supervision/open/:id): زيارة أو محضر حصر أو
 * تقرير مواد يُفتح في صفحة نوعه. ووثائق الاستلام تُعرض هنا برأسها ومرفقاتها.
 */
@Component({
  selector: 'app-document-page',
  imports: [
    DatePipe,
    ActionIcon,
    Alert,
    DeleteActionContent,
    EmptyState,
    DocumentFormDialog,
    DocumentHeader,
    DocumentPeople,
    SupervisionAttachments,
  ],
  templateUrl: './document-page.html',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class DocumentPage {
  private service = inject(SupervisionDocumentsService);
  private router = inject(Router);
  private confirm = inject(ConfirmService);

  readonly kindOf = DocumentKind;
  owner = SupervisionOwner.Document;
  editing = signal(false);

  page = new RecordPage<SupervisionDocument>({
    fetch: (id) => this.service.get(id),
    keys: (id) => [`SupervisionDocument:${id}`],
    loaded: (doc) => {
      const link = documentLink(doc);
      if (link[0] !== '/supervision/documents') this.router.navigate(link, { replaceUrl: true });
    },
  });

  /** نموذج هذه الصفحة للأنواع العامة وحدها */
  isGeneral = (doc: SupervisionDocument) => GENERAL_KINDS.includes(doc.kind);
  /** أول مرفق منتظر هو صورة الورقة الموقّعة */
  nextAttachment = (doc: SupervisionDocument) =>
    doc.needsScan && !doc.hasSignedScan ? AttachmentKind.SignedScan : AttachmentKind.Other;

  saved(doc: SupervisionDocument) {
    this.editing.set(false);
    this.page.show(doc);
  }

  async remove(doc: SupervisionDocument) {
    const sure = await this.confirm.ask(
      `حذف المسودة ${doc.number} (${doc.kindName})؟ لا يمكن التراجع عنه.`,
      'حذف',
      'حذف الوثيقة',
      'delete',
    );
    if (sure)
      this.page.act(
        'delete',
        this.service.remove(doc.id),
        'حُذفت الوثيقة',
        () =>
          doc.tender
            ? this.router.navigate(['/supervision/tenders', doc.tender.id], {
                queryParams: { tab: 'papers' },
              })
            : this.router.navigate(['/supervision/documents']),
        'delete',
      );
  }
}
