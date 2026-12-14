import { HttpEventType } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, OnDestroy, inject, input, output, signal } from '@angular/core';
import { Subscription, firstValueFrom } from 'rxjs';
import { fileSize } from '@core/utils/file-size';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ActionButton } from '@shared/ui/action-button';
import { ActionIcon } from '@shared/ui/action-icon';
import { errorMessage } from '@shared/ui/error-message';
import { FilePreview, PreviewFile } from '@shared/ui/file-preview';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { StudyProjectsService } from '../../data-access/study-projects.service';
import { StageTask, StudyQualityReport } from '../../data-access/studies.models';
import { FilePrinter } from '../../utils/print-file';

/** فحص في الواجهة قبل الرفع (الخادم يفحص المحتوى أيضاً) */
export function qualityReportProblem(file: File): string | null {
  const pdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!pdf) return 'تقرير ضبط الجودة يجب أن يكون ملف PDF';
  if (!file.size) return 'الملف فارغ';
  return null;
}

/**
 * تقرير ضبط الجودة (PDF، 2026-12-10): اسم الملف ومن رفعه ومتى، مع معاينة وتنزيل، وطباعة اختيارية (صفحة الطباعة والأرشفة).
 * مع taskId (المكلَّف بمهمة «رفع تقرير ضبط الجودة» وcanUploadReport) يظهر زر «رفع التقرير» أو «استبدال التقرير» بشريط تقدّم؛
 * الرفع يكمل المهمة فيُطلق `uploaded` بالمهمة المحدَّثة.
 */
@Component({
  selector: 'app-study-quality-report-file',
  imports: [ActionButton, ActionIcon, DatePipe, UtcPipe, FilePreview, Icon],
  template: `
    <div class="report" [class.empty]="!report()" [class.current]="highlight() && report()?.isCurrent">
      <app-icon class="file-icon" name="docText" [size]="20" />
      <div class="body">
        @if (report(); as r) {
          <span class="file-name" [title]="r.fileName">{{ r.fileName }}
            @if (highlight() && r.isCurrent) { <span class="tag">الحالي</span> }</span>
          <small class="muted">{{ size(r.size) }}، {{ r.uploadedByName }}، {{ r.uploadedAt | utc | date:'yyyy/MM/dd HH:mm' }}
            @if (showRound()) {، جولة الإحالة {{ r.referredAt | utc | date:'yyyy/MM/dd' }} }</small>
        } @else {
          <small class="muted">{{ emptyText() }}</small>
        }
        @if (progress() !== null) {
          <div class="bar" role="progressbar" aria-label="رفع التقرير" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="progress()">
            <span [style.width.%]="progress()"></span></div>
          <small class="muted">{{ progress()! < 100 ? progress() + '%' : 'جارٍ فحص الملف…' }}</small>
        }
        @if (error()) { <small class="form-error" role="alert">{{ error() }}</small> }
      </div>
      <div class="actions">
        @if (report(); as r) {
          <button type="button" class="btn btn-ghost btn-sm" (click)="preview(r)">معاينة</button>
          @if (printable()) {
            <button type="button" class="btn btn-sm" [disabled]="printing()" [attr.aria-busy]="printing()" (click)="print(r)">
              <app-icon name="printer" [size]="15" /> {{ printing() ? 'جارٍ التجهيز…' : 'طباعة' }}</button>
          }
          <button type="button" class="btn btn-ghost btn-sm" appAction="download" [iconSize]="15" [busy]="downloading()" busyLabel="جارٍ التنزيل…" (click)="download(r)">تنزيل</button>
        }
        @if (taskId()) {
          @if (progress() !== null) {
            <button type="button" class="btn btn-ghost btn-sm" (click)="cancel()">إلغاء</button>
          } @else {
            <button type="button" class="btn btn-sm" (click)="picker.click()">
              <app-action-icon kind="upload" [size]="15" /> {{ report() ? 'استبدال التقرير' : 'رفع التقرير (PDF)' }}</button>
          }
          <input #picker type="file" hidden accept="application/pdf,.pdf" (change)="picked(picker)" />
        }
      </div>
    </div>
    <app-file-preview [file]="viewing()" [load]="blob" [save]="downloadViewing" (closed)="viewing.set(null)" />
  `,
  styles: [
    `
    :host { display: block; min-width: 0; }
    .report { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 10px 12px;
      border-radius: var(--radius-md); background: var(--material, #fff); }
    .report.empty { background: transparent; border: 1.5px dashed var(--ink-300); }
    .report.current { box-shadow: inset 3px 0 0 var(--brand-600); }
    .file-icon { color: var(--brand-700); }
    .body { display: grid; gap: 3px; min-width: 0; }
    .file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--text-base); font-weight: 700; color: var(--ink-900); }
    small { font-size: var(--text-sm); }
    .tag { margin-inline-start: 6px; padding: 1px 8px; border-radius: var(--radius-full); font-size: var(--text-xs); color: var(--brand-700); background: var(--brand-50); }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
    .bar { height: 6px; border-radius: 3px; background: var(--fill-strong); overflow: hidden; margin-top: 4px; }
    .bar span { display: block; height: 100%; background: var(--brand-600); transition: width .2s; }
    @media (max-width: 640px) { .report { grid-template-columns: auto minmax(0, 1fr); } .actions { grid-column: 1 / -1; justify-content: flex-start; } }
  `,
  ],
})
export class StudyQualityReportFile implements OnDestroy {
  private service = inject(StudyProjectsService);
  private printer = inject(FilePrinter);
  private toast = inject(ToastService);

  report = input<StudyQualityReport | null | undefined>(null);
  /** مهمة الرفع حين يملك المستخدم رفع التقرير (canUploadReport)؛ null = عرض فقط */
  taskId = input<number | null>(null);
  /** زر «طباعة» (صفحة الطباعة والأرشفة) */
  printable = input(false);
  /** يميّز تقرير الجولة الحالية بين تقارير الجولات */
  highlight = input(false);
  showRound = input(false);
  emptyText = input('لم يُرفع التقرير بعد.');
  uploaded = output<StageTask>();

  size = fileSize;
  progress = signal<number | null>(null);
  error = signal('');
  downloading = signal(false);
  printing = signal(false);
  viewing = signal<PreviewFile | null>(null);
  private upload: Subscription | null = null;

  blob = (id: number) => this.service.qualityReportBlob(id);
  downloadViewing = () => {
    const r = this.report();
    if (r) void this.download(r);
  };

  picked(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    const task = this.taskId();
    if (!file || !task) return;
    this.error.set('');
    const problem = qualityReportProblem(file);
    if (problem) {
      this.error.set(problem);
      return;
    }
    this.progress.set(0);
    this.upload = this.service.uploadQualityReport(task, file).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress)
          this.progress.set(
            event.total ? Math.min(100, Math.round((100 * event.loaded) / event.total)) : 0,
          );
        else if (event.type === HttpEventType.Response && event.body)
          this.uploaded.emit(event.body);
      },
      error: (e) => {
        this.error.set(errorMessage(e, 'تعذّر رفع التقرير'));
        this.finish();
      },
      complete: () => this.finish(),
    });
  }

  cancel() {
    this.upload?.unsubscribe();
    this.finish();
  }

  private finish() {
    this.upload = null;
    this.progress.set(null);
  }

  preview(r: StudyQualityReport) {
    this.viewing.set({
      id: r.id,
      fileName: r.fileName,
      contentType: r.contentType || 'application/pdf',
    });
  }

  /** يطبع من إطار مخفي؛ إن تعذّرت الطباعة البرمجية يُعرض في المعاينة ليُطبع من شريط العارض */
  async print(r: StudyQualityReport) {
    if (this.printing()) return;
    this.printing.set(true);
    try {
      let file: Blob;
      try {
        file = await firstValueFrom(this.service.qualityReportBlob(r.id));
      } catch (e) {
        this.toast.error(errorMessage(e, 'تعذّر تحميل التقرير للطباعة'));
        return;
      }
      try {
        await this.printer.print(file);
      } catch {
        this.preview(r);
        this.toast.info('تعذّرت الطباعة المباشرة في هذا المتصفح: اطبع التقرير من شريط المعاينة.');
      }
    } finally {
      this.printing.set(false);
    }
  }

  async download(r: StudyQualityReport) {
    if (this.downloading()) return;
    this.downloading.set(true);
    try {
      if ((await this.service.downloadQualityReport(r)) === 'saved')
        this.toast.success(`حُفظ «${r.fileName}»`);
    } catch (e) {
      this.toast.error(errorMessage(e, 'تعذّر تنزيل التقرير'));
    } finally {
      this.downloading.set(false);
    }
  }

  ngOnDestroy() {
    this.upload?.unsubscribe();
  }
}
