import { Component, input, viewChild } from '@angular/core';
import { Alert } from '@shared/ui/alert';
import { DeleteActionContent } from '@shared/ui/delete-action-content';
import { EmptyState } from '@shared/ui/empty-state';
import {
  AttachmentKind,
  SupervisionDocument,
  SupervisionFinding,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { AcceptanceRecord } from '../../utils/acceptance-record';
import { DocumentEffect } from '../../utils/document-effects';
import { SupervisionAttachments } from '../common/supervision-attachments';
import { DocumentHeader } from '../documents/document-header';
import { DocumentPeople } from '../documents/document-people';

/**
 * هيكل صفحة وثيقة استلام أو تعاقد: رأسها بدورتها وتواقيعها، ثم محتوى نوعها (يُمرَّر داخله)، ثم لجنتها ومرفقاتها وحذفها.
 * أزرار النوع في الرأس: `<ng-container ngProjectAs="[actions]">`.
 */
@Component({
  selector: 'app-acceptance-page',
  imports: [
    Alert,
    DeleteActionContent,
    EmptyState,
    DocumentHeader,
    DocumentPeople,
    SupervisionAttachments,
  ],
  template: `
    <div class="page">
      <app-alert [message]="page().error()" retryLabel="إعادة المحاولة" (retry)="page().load()" />
      @if (page().record(); as r) {
        @let d = r.document;
        <app-document-header [section]="section()" [doc]="d" [effect]="effect()" (changed)="page().load()"><ng-content select="[actions]" /></app-document-header>
        <app-alert [message]="page().actionError()" />
        <ng-content />
        <app-document-people [members]="d.members" [people]="d.people" />
        <app-supervision-attachments [ownerType]="owner" [ownerId]="d.id" [canWrite]="d.canAttach" [defaultKind]="attachmentKind()" [findings]="findings()" (changed)="page().load()" />
        @if (d.canDelete) {
          <section class="panel danger-zone">
            <p class="muted">تُحذف الوثيقة ما دامت مسودة بلا مرفقات.</p>
            <button class="btn btn-danger" type="button" [disabled]="!!page().pending()" (click)="page().remove(r)"><app-delete-action-content [busy]="page().pending() === 'delete'" /></button>
          </section>
        }
      } @else if (page().loading()) { <app-empty-state panel>جارٍ التحميل…</app-empty-state> }
    </div>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../styles/supervision.scss',
  ],
})
export class AcceptancePage<T extends { document: SupervisionDocument }> {
  page = input.required<AcceptanceRecord<T>>();
  section = input.required<string>();
  /** أثر أرشفتها في العقد أو عملية التعاقد، إن لم يكفه نوعها */
  effect = input<DocumentEffect | null>(null);
  attachmentKind = input<number>(AttachmentKind.SignedScan);
  /** ملاحظات تُربط بها الصور (تقرير الجودة) */
  findings = input<Pick<SupervisionFinding, 'id' | 'refNumber' | 'description'>[] | null>(null);

  owner = SupervisionOwner.Document;
  private attachments = viewChild(SupervisionAttachments);

  /** بعد رفع صورة من خارج قسم المرفقات */
  reloadAttachments() {
    this.attachments()?.reload();
  }
}
