import { DatePipe } from '@angular/common';
import { Component, OnDestroy, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { fileSize } from '@core/utils/file-size';
import { ActionButton } from '@shared/ui/action-button';
import { fileIcon } from '@shared/ui/attachments-panel';
import { errorMessage } from '@shared/ui/error-message';
import { FilePreview } from '@shared/ui/file-preview';
import { Icon } from '@shared/ui/icon';
import { ToastService } from '@shared/ui/toast.service';
import { StudyAccess } from '../../data-access/study-access';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import {
  DrawingKind,
  StudyArchiveDrawing,
  StudyAttachment,
} from '../../data-access/studies.models';
import { FilePrinter } from '../../utils/print-file';
import { StudyStatusChip } from '../common/study-status-chip';

/** من أين تُجلب ملفات المخططات: مسارات الدراسات، أو مسارات مشروع الإشراف الذي فُتح من الدراسة */
export type DrawingFilesSource = Pick<StudyAttachmentsService, 'previewBlob' | 'download'>;

/** عدد ملفات المخططات: ما يُطبع من المتصفح (PDF والصور) وما يُنزَّل (DWG وOffice والمضغوط…) */
export function archiveTally(drawings: readonly StudyArchiveDrawing[]) {
  const files = drawings.flatMap((d) => d.files);
  const printable = files.filter((f) => f.previewable).length;
  return {
    drawings: drawings.length,
    files: files.length,
    printable,
    downloadOnly: files.length - printable,
  };
}

/**
 * مخططات المشروع بملفاتها للقراءة فقط (صفحتا الطباعة والأرشفة وتسليم المشروع): بطاقة لكل مخطط بنوعه ورقمه وتاريخه وقسمه
 * وحالته، وللمعماري «النسخة المطبوعة» (آخر نسخة معتمدة وإلا آخر نسخة)، ثم ملفاته وملفات تلك النسخة.
 * ما يُعاين (PDF والصور) يُعاين ويُطبع من المتصفح، وكل ملف يُنزَّل تدفقاً. لا رفع ولا حذف هنا.
 * ما أُرسل للطباعة في هذه الجلسة يُعلَّم ليتابع مكتب الطباعة ما بقي (لا يُحفظ في الخادم).
 */
@Component({
  selector: 'app-study-archive-drawings',
  imports: [ActionButton, DatePipe, RouterLink, FilePreview, Icon, StudyStatusChip],
  templateUrl: './archive-drawings.html',
  styles: [
    `
    :host { display: block; min-width: 0; }
    .empty { margin: 0; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; margin-bottom: 14px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chips button { min-height: 30px; padding: 0 12px; border-radius: var(--radius-full); background: var(--fill); color: var(--ink-600); font-size: var(--text-base); font-weight: 700; box-shadow: none; }
    .chips button small { font-weight: 400; opacity: .75; }
    .chips button.on { background: var(--brand-600); color: var(--on-brand); }
    .tally { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: var(--text-base); color: var(--ink-600); }
    .tally .progress { display: inline-flex; align-items: center; gap: 4px; color: var(--brand-700); font-weight: 700; }
    .list { display: grid; gap: 12px; }
    .drawing { display: grid; gap: 10px; padding: 14px; border-radius: var(--radius-lg); border: 1px solid var(--border); background: var(--surface); }
    .drawing header { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; }
    .kind { padding: 3px 10px; border-radius: var(--radius-full); background: var(--brand-50); color: var(--brand-700); font-size: var(--text-sm); font-weight: 700; white-space: nowrap; }
    .title { display: grid; gap: 1px; min-width: 0; }
    .title strong { font-size: var(--text-lg); color: var(--ink-900); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .title .mono { font-size: var(--text-sm); color: var(--ink-500); text-decoration: none; }
    .title a.mono { color: var(--brand-700); }
    .title a.mono:hover { text-decoration: underline; }
    .meta { display: flex; flex-wrap: wrap; gap: 6px 22px; margin: 0; font-size: var(--text-base); }
    .meta div { display: flex; align-items: center; gap: 6px; }
    .meta dt { color: var(--ink-500); }
    .meta dd { margin: 0; display: inline-flex; align-items: center; gap: 6px; color: var(--ink-800); font-weight: 700; }
    .no-files { margin: 0; display: flex; align-items: center; gap: 6px; font-size: var(--text-base); color: var(--warning-700); }
    .files { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
    .files li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 8px 10px; border-radius: var(--radius-sm); background: var(--fill); }
    .files li.printed { background: var(--brand-50); }
    .file-icon { color: var(--brand-700); }
    .file-info { display: grid; min-width: 0; justify-items: start; }
    .file-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--text-md); font-weight: 700; color: var(--ink-900); }
    .file-info small { font-size: var(--text-sm); color: var(--ink-500); }
    .file-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 6px; }
    .sent { display: inline-flex; align-items: center; gap: 4px; font-size: var(--text-sm); color: var(--brand-700); font-weight: 700; }
    .pct { color: var(--ink-500); font-size: var(--text-sm); }
    @media (max-width: 640px) {
      .drawing header { grid-template-columns: minmax(0, 1fr) auto; }
      .kind { grid-column: 1 / -1; justify-self: start; }
      .files li { grid-template-columns: auto minmax(0, 1fr); }
      .file-actions { grid-column: 1 / -1; justify-content: flex-start; }
    }
  `,
  ],
})
export class StudyArchiveDrawings implements OnDestroy {
  private studyFiles = inject(StudyAttachmentsService);
  private printer = inject(FilePrinter);
  private toast = inject(ToastService);

  drawings = input.required<StudyArchiveDrawing[]>();
  /** أزرار «طباعة» (صفحة الطباعة والأرشفة)؛ صفحة التسليم تعاين وتنزّل فقط */
  printable = input(true);
  emptyText = input('لا مخططات لهذا المشروع.');
  /** مصدر آخر للملفات: يعرضها من لا يدخل صفحات الدراسات (فرع الإشراف)، فلا روابط إلى صفحات المخططات */
  files = input<DrawingFilesSource | null>(null);
  private attachments = computed<DrawingFilesSource>(() => this.files() ?? this.studyFiles);

  private access = inject(StudyAccess).can;
  linked = computed(() => !this.files() && this.access().viewDrawings);
  readonly architectural = DrawingKind.Architectural;
  size = fileSize;
  icon = fileIcon;

  kind = signal<0 | DrawingKind>(0);
  /** أنواع المخططات الموجودة فقط، بترتيب النوع، مع عددها */
  kinds = computed(() => {
    const counts = new Map<DrawingKind, { value: DrawingKind; label: string; count: number }>();
    for (const d of this.drawings()) {
      const k = counts.get(d.kind) ?? { value: d.kind, label: d.kindName, count: 0 };
      k.count++;
      counts.set(d.kind, k);
    }
    return [...counts.values()].sort((a, b) => a.value - b.value);
  });
  shown = computed(() => {
    const k = this.kind();
    return k ? this.drawings().filter((d) => d.kind === k) : this.drawings();
  });
  tally = computed(() => archiveTally(this.drawings()));

  /** الملف الذي يُجهَّز للطباعة الآن، وما أُرسل للطباعة في هذه الجلسة */
  printing = signal<number | null>(null);
  printed = signal<ReadonlySet<number>>(new Set());
  downloading = signal<Record<number, number | null>>({});
  private downloads = new Map<number, AbortController>();

  viewing = signal<StudyAttachment | null>(null);
  previewBlob = (id: number) => this.attachments().previewBlob(id);
  downloadViewing = () => {
    const v = this.viewing();
    if (v) void this.download(v);
  };

  /** يجلب الملف ويطبعه من إطار مخفي؛ إن تعذّرت الطباعة البرمجية يُعرض في المعاينة ليُطبع من شريط العارض */
  async print(f: StudyAttachment) {
    if (this.printing() !== null) return;
    this.printing.set(f.id);
    try {
      let blob: Blob;
      try {
        blob = await firstValueFrom(this.attachments().previewBlob(f.id));
      } catch (e) {
        this.toast.error(errorMessage(e, 'تعذّر تحميل الملف للطباعة'));
        return;
      }
      try {
        await this.printer.print(blob);
        this.printed.update((s) => new Set(s).add(f.id));
      } catch {
        this.viewing.set(f);
        this.toast.info('تعذّرت الطباعة المباشرة في هذا المتصفح: اطبع الملف من شريط المعاينة.');
      }
    } finally {
      this.printing.set(null);
    }
  }

  async download(f: StudyAttachment) {
    if (this.downloads.has(f.id)) return;
    const abort = new AbortController();
    this.downloads.set(f.id, abort);
    this.downloading.update((d) => ({ ...d, [f.id]: null }));
    try {
      const result = await this.attachments().download(
        f,
        (received, total) => {
          if (total)
            this.downloading.update((d) => ({
              ...d,
              [f.id]: Math.min(100, Math.round((100 * received) / total)),
            }));
        },
        abort.signal,
      );
      if (result === 'saved') this.toast.success(`حُفظ «${f.fileName}»`);
    } catch (e) {
      this.toast.error(errorMessage(e, 'تعذر تنزيل الملف'));
    } finally {
      this.downloads.delete(f.id);
      this.downloading.update((d) => {
        const { [f.id]: _gone, ...rest } = d;
        return rest;
      });
    }
  }

  cancelDownload(id: number) {
    this.downloads.get(id)?.abort();
  }

  ngOnDestroy() {
    this.downloads.forEach((c) => c.abort());
    this.printer.release();
  }
}
