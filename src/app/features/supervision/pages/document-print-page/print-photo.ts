import { Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { SupervisionRecordsService } from '../../data-access/supervision-records.service';

/** صورة ملاحظة في الورقة: تُجلب بعد رمز الدخول وتُعرض من رابط محلي يُحرَّر عند مغادرة الصفحة */
@Component({
  selector: 'app-print-photo',
  template: `@if (url(); as src) { <img width="320" height="240" [src]="src" [alt]="alt()"> } @else if (failed()) { <span>تعذّر تحميل الصورة</span> }`,
  styles: [
    `img { width: auto; height: auto; max-width: 100%; max-height: 60mm; object-fit: contain; }`,
  ],
})
export class PrintPhoto implements OnInit {
  private service = inject(SupervisionRecordsService);
  private destroyed = inject(DestroyRef);

  photoId = input.required<number>();
  alt = input('');
  url = signal('');
  failed = signal(false);

  ngOnInit() {
    const loading = this.service.attachmentBlob(this.photoId()).subscribe({
      next: (blob) => this.url.set(URL.createObjectURL(blob)),
      error: () => this.failed.set(true),
    });
    this.destroyed.onDestroy(() => {
      loading.unsubscribe();
      if (this.url()) URL.revokeObjectURL(this.url());
    });
  }
}
