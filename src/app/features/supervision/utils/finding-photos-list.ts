import { inject, signal } from '@angular/core';
import { orEmpty } from '@core/http/or-empty';
import { SupervisionRecordsService } from '../data-access/supervision-records.service';
import { SupervisionAttachment, SupervisionOwner } from '../data-access/supervision.models';

/** صور ملاحظات وثيقة كشف (زيارة أو تقرير جودة): تُحمَّل مع سجلها، وتُعرض كل صورة تحت ملاحظتها. تُنشأ كحقل في المكوّن */
export class FindingPhotosList {
  private service = inject(SupervisionRecordsService);
  private photos = signal<SupervisionAttachment[]>([]);

  load(documentId: number) {
    this.service
      .attachments(SupervisionOwner.Document, documentId)
      .pipe(orEmpty(() => undefined))
      .subscribe((list) => this.photos.set(list.filter((a) => a.findingId)));
  }

  of(findingId: number) {
    return this.photos().filter((p) => p.findingId === findingId);
  }
}
