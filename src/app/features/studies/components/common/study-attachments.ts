import { HttpEventType } from '@angular/common/http';
import {
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { fileSize } from '@core/utils/file-size';
import { canStreamToDisk } from '@core/utils/stream-download';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ActionIcon } from '@shared/ui/action-icon';
import { Alert } from '@shared/ui/alert';
import { ConfirmService } from '@shared/ui/confirm.service';
import { errorMessage } from '@shared/ui/error-message';
import { Icon, IconName } from '@shared/ui/icon';
import { FilePreview } from '@shared/ui/file-preview';
import { ToastService } from '@shared/ui/toast.service';
import { latestRequest } from '@shared/ui/track-request';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import { StudyAttachment, StudyLookup, StudyOwnerType } from '../../data-access/studies.models';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ActionButton } from '@shared/ui/action-button';
import { liveReload } from '@core/services/live-reload';

/** الحد الأقصى لعدد المرفقات في السجل الواحد (يفرضه الخادم أيضاً) */
const MAX_FILES = 100;
/** تلميح لنافذة اختيار الملفات فقط؛ الخادم يكشف النوع من محتوى الملف */
const ACCEPT =
  '.jpg,.jpeg,.png,.gif,.webp,.bmp,.tif,.tiff,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.dwg,.dxf,.txt,.csv,.zip,.rar,.7z';

/** رسالة الخادم حين لا يكون مجلد المرفقات مضبوطاً (FileStorage:Root) */
const STORAGE_NOT_READY = /FileStorage/i;

type UploadState = 'wait' | 'up' | 'error';
interface UploadItem {
  key: number;
  file: File;
  typeId: number;
  typeName: string;
  state: UploadState;
  progress: number;
  error: string;
}

/** أيقونة الملف من نوعه (تُستعمل أيضاً في قائمة ملفات المخططات للطباعة والأرشفة) */
export function studyFileIcon(a: Pick<StudyAttachment, 'contentType' | 'fileName'>): IconName {
  const t = a.contentType;
  // الخادم يرسل DWG/DXF بنوع image/vnd.dwg|dxf، فتُفحص المخططات الهندسية قبل الصور
  if (/dwg|dxf|acad|cad/i.test(t) || /\.(dwg|dxf)$/i.test(a.fileName)) return 'ruler';
  if (t.startsWith('image/')) return 'photo';
  if (t === 'application/pdf' || t.includes('word') || t.startsWith('text/')) return 'docText';
  if (t.includes('sheet') || t.includes('excel')) return 'table';
  if (t.includes('presentation') || t.includes('powerpoint')) return 'presentation';
  if (t.includes('zip') || t.includes('rar') || t.includes('7z') || t.includes('compressed'))
    return 'zip';
  return 'paperclip';
}

/**
 * مرفقات سجل دراسة (طلب، تكليف، رد، أمر بدء…): جدول بالمرفقات، ورفع متعدد من نافذة الاختيار أو بالسحب والإفلات.
 * - ملف واحد لكل طلب رفع، متتابعة، مع شريط تقدّم لكل ملف وإمكانية الإلغاء. لا سقف لحجم الملف (يصل إلى 1GB).
 * - المعاينة للصور وPDF فقط داخل نافذة؛ باقي الصيغ تُنزَّل. التنزيل تدفقاً إلى القرص (Chrome وEdge) فلا يملأ الذاكرة.
 * - الرفع والحذف حسب `canWrite` وعلم `canDelete` من الخادم؛ والخادم يفحص الصلاحية من جديد في كل طلب.
 */
@Component({
  selector: 'app-study-attachments',
  imports: [
    ActionButton,
    SearchSelect,
    SelectOption,
    DatePipe,
    UtcPipe,
    ActionIcon,
    Alert,
    Icon,
    FilePreview,
  ],
  templateUrl: './study-attachments.html',
  styles: [
    `
    .count { font-weight: 400; color: var(--ink-500); }
    .note { margin: 10px 0 0; font-size: var(--text-base); }
    .uploader { display: grid; grid-template-columns: minmax(0, 240px) minmax(0, 1fr); gap: 14px; align-items: end; padding: 14px; border-radius: var(--radius-md);
      background: var(--fill); border: 1.5px dashed transparent; margin-bottom: 14px; }
    .uploader.over { border-color: var(--brand-500); background: var(--brand-50); }
    .type-pick { display: grid; gap: 6px; }
    .drop { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-height: 44px; color: var(--ink-600); font-size: var(--text-base); }
    @media (max-width: 640px) { .uploader { grid-template-columns: minmax(0, 1fr); } }
    .queue { list-style: none; margin: 0 0 14px; padding: 0; display: grid; gap: 8px; }
    .queue li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(80px, 180px) auto auto; align-items: center; gap: 12px; padding: 10px 12px; border-radius: var(--radius-sm); background: var(--fill); }
    .queue li.failed { box-shadow: inset 0 0 0 1.5px var(--danger-500); }
    .q-info { display: grid; min-width: 0; }
    .q-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--text-base); }
    .q-info small, .pct { color: var(--ink-500); font-size: var(--text-sm); }
    .q-error { color: var(--danger-700) !important; }
    .bar { height: 6px; border-radius: 3px; background: var(--fill-strong); overflow: hidden; }
    .bar span { display: block; height: 100%; background: var(--brand-600); transition: width .2s; }
    .file { display: inline-flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; color: var(--brand-700); }
    .file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--ink-900); font-weight: 700; }
    .actions-col { width: 1%; }
    .cell-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; white-space: nowrap; }
    .del { color: var(--danger-700); }
    .when { display: block; color: var(--ink-500); font-size: var(--text-sm); }
    @media (max-width: 640px) { .queue li { grid-template-columns: minmax(0, 1fr) auto; } .queue .bar { grid-column: 1 / -1; order: 3; } }
  `,
  ],
})
export class StudyAttachments implements OnDestroy {
  private service = inject(StudyAttachmentsService);
  private lookups = inject(StudyLookupsService);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);
  private latest = latestRequest();

  ownerType = input.required<StudyOwnerType>();
  ownerId = input.required<number>();
  /** رفع وحذف: صلاحية تعديل صاحب المرفق وأن لا يكون ملغى (الخادم يتحقق من جديد) */
  canWrite = input(false);
  /**
   * سبب يمنع حذف آخر مرفق (مخطط بانتظار المراجعة، 2026-12-10): يختفي زر حذف الملف الوحيد ويظهر السبب.
   * canDelete من الخادم لا يحسب هذه القاعدة، والخادم يرفض الحذف بـ 400 على أي حال.
   */
  keepLastFile = input<string | null>(null);
  lastKept = computed(() => !!this.keepLastFile() && this.items().length <= 1);
  /** أُضيف مرفق أو حُذف — ليُحدَّث سجل الدراسة */
  changed = output<void>();

  readonly max = MAX_FILES;
  readonly accept = ACCEPT;
  readonly streamable = canStreamToDisk();
  size = fileSize;
  icon = studyFileIcon;

  items = signal<StudyAttachment[]>([]);
  loading = signal(false);
  error = signal('');

  types = signal<StudyLookup[]>([]);
  typesLoaded = signal(false);
  typeId = signal<number | null>(null);
  pickError = signal('');
  /** الخادم أعلن أن مجلد المرفقات غير مضبوط: يتوقف الرفع بهذه الصفحة حتى إعادة تحميلها */
  storageDown = signal(false);
  dragOver = signal(false);
  queue = signal<UploadItem[]>([]);
  uploading = computed(() => this.queue().some((q) => q.state === 'up'));
  full = computed(
    () => this.items().length + this.queue().filter((q) => q.state !== 'error').length >= MAX_FILES,
  );

  /** تنزيلات جارية: معرّف المرفق → نسبة التقدّم (null = حجم غير معروف) */
  downloading = signal<Record<number, number | null>>({});
  removing = signal<ReadonlySet<number>>(new Set());
  /** المرفق المعروض في نافذة المعاينة (`app-file-preview`) */
  viewing = signal<StudyAttachment | null>(null);
  previewBlob = (id: number) => this.service.previewBlob(id);
  /** «تنزيل» من نافذة المعاينة: نفس التنزيل تدفقاً إلى القرص مع التقدّم */
  downloadViewing = () => {
    const v = this.viewing();
    if (v) void this.download(v);
  };

  private seq = 0;
  private running = false;
  private cancels = new Map<number, () => void>();
  private downloads = new Map<number, AbortController>();
  private destroyed = false;

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load());
    effect(() => {
      this.ownerType();
      this.ownerId();
      untracked(() => this.load());
    });
    effect(() => {
      if (this.canWrite() && !this.typesLoaded()) untracked(() => this.loadTypes());
    });
  }

  load() {
    this.latest(
      this.service.list(this.ownerType(), this.ownerId()),
      this.loading,
      this.error,
      (list) => this.items.set(list),
    );
  }

  private loadTypes() {
    this.typesLoaded.set(true);
    this.lookups.lookup('attachmentTypes', true).subscribe({
      next: (list) => {
        this.types.set(list);
        if (list.length === 1) this.typeId.set(list[0].id);
      },
      error: (e) => this.pickError.set(errorMessage(e, 'تعذر تحميل أنواع المرفقات')),
    });
  }

  // ─────────── الرفع ───────────
  over(event: DragEvent, on: boolean) {
    event.preventDefault();
    this.dragOver.set(on && !this.full());
  }

  dropped(event: DragEvent) {
    event.preventDefault();
    this.dragOver.set(false);
    if (event.dataTransfer?.files.length) this.enqueue(Array.from(event.dataTransfer.files));
  }

  picked(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = ''; // ليُقبل اختيار الملف نفسه مرة أخرى
    if (files.length) this.enqueue(files);
  }

  private enqueue(files: File[]) {
    this.pickError.set('');
    const type = this.types().find((t) => t.id === this.typeId());
    if (!type) {
      this.pickError.set('اختر نوع المرفق أولاً');
      return;
    }
    if (!this.canWrite()) return;

    const room =
      MAX_FILES - this.items().length - this.queue().filter((q) => q.state !== 'error').length;
    const accepted = files.slice(0, Math.max(0, room));
    if (accepted.length < files.length)
      this.pickError.set(
        `لا يتسع السجل لكل الملفات (الحد ${MAX_FILES}) — أُضيف ${accepted.length} فقط`,
      );
    const empty = accepted.filter((f) => f.size === 0);
    if (empty.length) this.pickError.set(`ملف فارغ مُهمَل: ${empty.map((f) => f.name).join('، ')}`);

    const added: UploadItem[] = accepted
      .filter((f) => f.size > 0)
      .map((file) => ({
        key: ++this.seq,
        file,
        typeId: type.id,
        typeName: type.name,
        state: 'wait',
        progress: 0,
        error: '',
      }));
    if (!added.length) return;
    this.queue.update((q) => [...q, ...added]);
    void this.drain();
  }

  private patch(key: number, change: Partial<UploadItem>) {
    this.queue.update((q) => q.map((i) => (i.key === key ? { ...i, ...change } : i)));
  }

  /** يرفع بالتتابع ملفاً واحداً لكل طلب */
  private async drain() {
    if (this.running) return;
    this.running = true;
    try {
      for (let next = this.nextWaiting(); next && !this.destroyed; next = this.nextWaiting())
        await this.send(next);
    } finally {
      this.running = false;
    }
  }

  private nextWaiting() {
    return this.queue().find((q) => q.state === 'wait');
  }

  private send(item: UploadItem): Promise<void> {
    return new Promise<void>((resolve) => {
      const done = () => {
        this.cancels.delete(item.key);
        resolve();
      };
      this.patch(item.key, { state: 'up', progress: 0 });
      const sub = this.service
        .upload(this.ownerType(), this.ownerId(), item.typeId, item.file)
        .subscribe({
          next: (event) => {
            if (event.type === HttpEventType.UploadProgress) {
              this.patch(item.key, {
                progress: event.total
                  ? Math.min(100, Math.round((100 * event.loaded) / event.total))
                  : 0,
              });
            } else if (event.type === HttpEventType.Response && event.body) {
              this.items.update((list) => [event.body!, ...list]);
              this.queue.update((q) => q.filter((i) => i.key !== item.key));
              this.changed.emit();
            }
          },
          error: (e) => {
            const message = errorMessage(e, 'تعذر رفع الملف');
            this.patch(item.key, { state: 'error', error: message });
            // إعداد خادم ناقص (مجلد المرفقات) لا يُحل بإعادة الملفات: نوقف البقية بدل أن يفشل كلٌّ منها على حدة
            if (STORAGE_NOT_READY.test(message)) {
              this.storageDown.set(true);
              this.queue.update((q) =>
                q.map((i) => (i.state === 'wait' ? { ...i, state: 'error', error: message } : i)),
              );
            }
            done();
          },
          complete: done,
        });
      this.cancels.set(item.key, () => {
        sub.unsubscribe();
        done();
      });
    });
  }

  cancelUpload(item: UploadItem) {
    this.cancels.get(item.key)?.();
    this.queue.update((q) => q.filter((i) => i.key !== item.key));
  }

  // ─────────── التنزيل ───────────
  async download(a: StudyAttachment) {
    if (this.downloads.has(a.id)) return;
    const abort = new AbortController();
    this.downloads.set(a.id, abort);
    this.downloading.update((d) => ({ ...d, [a.id]: null }));
    try {
      const result = await this.service.download(
        a,
        (received, total) => {
          if (total)
            this.downloading.update((d) => ({
              ...d,
              [a.id]: Math.min(100, Math.round((100 * received) / total)),
            }));
        },
        abort.signal,
      );
      if (result === 'saved') this.toast.success(`حُفظ «${a.fileName}»`);
    } catch (e) {
      this.toast.error(errorMessage(e, 'تعذر تنزيل الملف'));
    } finally {
      this.downloads.delete(a.id);
      this.downloading.update((d) => {
        const { [a.id]: _gone, ...rest } = d;
        return rest;
      });
    }
  }

  cancelDownload(id: number) {
    this.downloads.get(id)?.abort();
  }

  // ─────────── الحذف ───────────
  async remove(a: StudyAttachment) {
    if (
      !(await this.confirm.ask(
        `حذف المرفق «${a.fileName}»؟ لا يمكن التراجع.`,
        'حذف',
        undefined,
        'delete',
      )) ||
      this.removing().has(a.id)
    )
      return;
    this.removing.update((ids) => new Set(ids).add(a.id));
    this.service
      .remove(a.id)
      .subscribe({
        next: () => {
          this.items.update((list) => list.filter((x) => x.id !== a.id));
          this.toast.success('حُذف المرفق', 'delete');
          this.changed.emit();
        },
        error: (e) => this.toast.error(errorMessage(e, 'تعذر حذف المرفق')),
      })
      .add(() =>
        this.removing.update((ids) => {
          const remaining = new Set(ids);
          remaining.delete(a.id);
          return remaining;
        }),
      );
  }

  ngOnDestroy() {
    this.destroyed = true;
    this.downloads.forEach((c) => c.abort());
    this.cancels.forEach((cancel) => cancel());
  }
}
