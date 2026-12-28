import { HttpEventType } from '@angular/common/http';
import { Component, inject, input, output, signal } from '@angular/core';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { errorMessage } from '@shared/ui/error-message';
import { FilePreview } from '@shared/ui/file-preview';
import { Icon } from '@shared/ui/icon';
import { SupervisionRecordsService } from '../../data-access/supervision-records.service';
import {
  AttachmentKind,
  SupervisionAttachment,
  SupervisionOwner,
} from '../../data-access/supervision.models';

/**
 * صور ملاحظة: تُفتح في المعاينة، وتُضاف من صفحة الزيارة مربوطة بملاحظتها. صور آيفون (HEIC) لا يعرضها المتصفح فتُنزَّل.
 */
@Component({
  selector: 'app-finding-photos',
  imports: [ActionIcon, Alert, FilePreview, Icon],
  template: `
    <div class="photos">
      @for (p of photos(); track p.id) {
        <button type="button" class="btn btn-ghost btn-sm" (click)="open(p)">@if (p.previewable) { <app-icon name="photo" [size]="15" /> } @else { <app-action-icon kind="download" [size]="15" /> } {{ p.caption || p.fileName }}</button>
      }
      @if (visitId()) {
        <button type="button" class="btn btn-ghost btn-sm" [disabled]="progress() !== null" [attr.aria-label]="'إضافة صورة للملاحظة ' + refNumber()" (click)="picker.click()">{{ progress() === null ? '+ صورة' : 'جارٍ الرفع… ' + progress() + '%' }}</button>
        <input #picker type="file" accept="image/*,.heic,.heif" hidden (change)="picked(picker)">
      }
    </div>
    <app-alert [message]="error()" />
    <app-file-preview [file]="viewing()" [load]="blob" (closed)="viewing.set(null)" />`,
  styles: [
    `
    .photos { display: flex; flex-wrap: wrap; gap: 8px; }
    .photos button { max-width: 100%; overflow-wrap: anywhere; }
  `,
  ],
})
export class FindingPhotos {
  private service = inject(SupervisionRecordsService);

  photos = input.required<readonly SupervisionAttachment[]>();
  findingId = input.required<number>();
  refNumber = input.required<number>();
  /** الزيارة التي تُرفع إليها الصورة؛ null = عرض فقط */
  visitId = input<number | null>(null);
  added = output<void>();

  viewing = signal<SupervisionAttachment | null>(null);
  progress = signal<number | null>(null);
  error = signal('');
  blob = (id: number) => this.service.attachmentBlob(id);

  open(photo: SupervisionAttachment) {
    if (photo.previewable) {
      this.viewing.set(photo);
      return;
    }
    this.error.set('');
    this.service
      .downloadAttachment(photo)
      .catch((e) => this.error.set(errorMessage(e, 'تعذّر تنزيل الصورة')));
  }

  picked(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    const visitId = this.visitId();
    if (!file || !visitId || this.progress() !== null) return;
    this.error.set('');
    this.progress.set(0);
    this.service
      .upload(SupervisionOwner.Document, visitId, file, {
        kind: AttachmentKind.FieldPhoto,
        findingId: this.findingId(),
      })
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress && event.total)
            this.progress.set(Math.min(100, Math.round((100 * event.loaded) / event.total)));
          else if (event.type === HttpEventType.Response) this.added.emit();
        },
        error: (e) => {
          this.error.set(errorMessage(e, 'تعذّر رفع الصورة'));
          this.progress.set(null);
        },
        complete: () => this.progress.set(null),
      });
  }
}
