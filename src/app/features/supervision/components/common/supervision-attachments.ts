import { Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { liveReload } from '@core/services/live-reload';
import { AttachmentsPanel, AttachmentsSource } from '@shared/ui/attachments-panel';
import { ToastService } from '@shared/ui/toast.service';
import {
  AttachmentKind,
  SupervisionAttachment,
  SupervisionFinding,
  SupervisionOwner,
} from '../../data-access/supervision.models';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionRecordsService } from '../../data-access/supervision-records.service';
import { AttachmentEditDialog } from './attachment-edit-dialog';

/** اسم نوع السجل في مفاتيح التحديث اللحظي */
const OWNER_KEYS: Record<SupervisionOwner, string> = {
  [SupervisionOwner.Project]: 'SupervisionProject',
  [SupervisionOwner.Contract]: 'SupervisionContract',
  [SupervisionOwner.Contractor]: 'SupervisionContractor',
  [SupervisionOwner.Guarantee]: 'SupervisionGuarantee',
  [SupervisionOwner.Document]: 'SupervisionDocument',
  [SupervisionOwner.Tender]: 'SupervisionTender',
  [SupervisionOwner.Bid]: 'SupervisionBid',
};

/**
 * مرفقات سجل إشراف (مشروع، عقد، وثيقة، عملية تعاقد، عرض…) بجدول المرفقات المشترك: النوع يُختار قبل الرفع، والشرح والملاحظة
 * المرتبطة يُعدَّلان بعده. الصيغ كالدراسات وتزيد عليها ملفات الخرائط والفيديو وصور آيفون (العمل ميداني).
 */
@Component({
  selector: 'app-supervision-attachments',
  imports: [AttachmentsPanel, AttachmentEditDialog],
  styles: [`:host { display: block; min-width: 0; }`],
  template: `
    <app-attachments-panel [heading]="heading()" [source]="source()" [kinds]="kindOptions()" [defaultKind]="defaultKind()"
      [canWrite]="canWrite()" [editable]="editable" (edit)="editing.set($event)" (changed)="changed.emit()"
      formats="صور (ومنها صور آيفون) وPDF ومستندات Office ومخططات DWG/DXF وملفات خرائط وفيديو وملفات مضغوطة"
      moreAccept=".heic,.heif,.odt,.ods,.odp,.json,.xml,.kml,.kmz,.geojson,.gpx,.mp4,.mov,.mp3,.wav,.m4a" />
    @if (editing(); as file) {
      <app-attachment-edit-dialog [file]="file" [kinds]="kinds()" [findings]="findings()" (saved)="edited()" (closed)="editing.set(null)" />
    }
  `,
})
export class SupervisionAttachments {
  private service = inject(SupervisionRecordsService);
  private toast = inject(ToastService);
  private panel = viewChild(AttachmentsPanel);

  ownerType = input.required<SupervisionOwner>();
  ownerId = input.required<number>();
  heading = input('المرفقات');
  /** علم canAttach (أو canEdit) من الخادم */
  canWrite = input(false);
  defaultKind = input<number>(AttachmentKind.Other);
  /** ملاحظات العقد لربط صور الزيارة بها؛ null لغير الزيارات */
  findings = input<Pick<SupervisionFinding, 'id' | 'refNumber' | 'description'>[] | null>(null);
  /** رُفع مرفق أو حُذف أو عُدِّل نوعه: قد يتغيّر ما يسمح به السجل (الأرشفة تنتظر الصورة الموقّعة) */
  changed = output<void>();

  kinds = inject(SupervisionLookupsService).enum('attachmentKind');
  kindOptions = computed(() => {
    const kinds = this.kinds();
    return kinds.length ? kinds.map((k) => ({ id: k.value, name: k.name })) : null;
  });
  editing = signal<SupervisionAttachment | null>(null);
  editable = (file: SupervisionAttachment) => file.canEdit;

  source = computed<AttachmentsSource<SupervisionAttachment>>(() => {
    const ownerType = this.ownerType();
    const ownerId = this.ownerId();
    return {
      list: () => this.service.attachments(ownerType, ownerId),
      upload: (file, kind) => this.service.upload(ownerType, ownerId, file, { kind }),
      remove: (id) => this.service.removeAttachment(id),
      previewBlob: (id) => this.service.attachmentBlob(id),
      download: (file, onProgress, signal) =>
        this.service.downloadAttachment(file, onProgress, signal),
      kindName: (file) => file.kindName,
      note: (file) =>
        [file.findingRefNumber ? `الملاحظة ${file.findingRefNumber}` : '', file.caption ?? '']
          .filter(Boolean)
          .join('، ') || null,
    };
  });

  constructor() {
    liveReload('supervision', () => this.panel()?.load(), {
      keys: () => [`${OWNER_KEYS[this.ownerType()]}:${this.ownerId()}`],
    });
  }

  /** أُضيف مرفق من خارج الجدول (صورة ملاحظة في الزيارة) */
  reload() {
    this.panel()?.load();
  }

  edited() {
    this.editing.set(null);
    this.toast.success('حُفظ نوع المرفق وشرحه', 'save');
    this.panel()?.load();
    this.changed.emit();
  }
}
