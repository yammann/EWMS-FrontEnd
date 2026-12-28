import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { liveReload } from '@core/services/live-reload';
import { AttachmentsPanel, AttachmentsSource } from '@shared/ui/attachments-panel';
import { errorMessage } from '@shared/ui/error-message';
import { StudyAttachmentsService } from '../../data-access/study-attachments.service';
import { StudyLookupsService } from '../../data-access/study-lookups.service';
import { StudyAttachment, StudyLookup, StudyOwnerType } from '../../data-access/studies.models';

/**
 * مرفقات سجل دراسة (طلب، تكليف، رد، أمر بدء…): جدول المرفقات المشترك (`app-attachments-panel`) من مصدر الدراسات،
 * بأنواع المرفقات من إعدادات الدراسات. الرفع والحذف حسب `canWrite` وعلم `canDelete` من الخادم.
 */
@Component({
  selector: 'app-study-attachments',
  imports: [AttachmentsPanel],
  template: `
    <app-attachments-panel [utc]="true" [source]="source()" [kinds]="types()" [kindsError]="typesError()" [canWrite]="canWrite()" [keepLastFile]="keepLastFile()"
      formats="صور وPDF ومستندات Office ومخططات DWG/DXF ونصوص وملفات مضغوطة"
      noKindsText="لا توجد أنواع مرفقات فعّالة — أضفها من «إعدادات الدراسات»."
      (changed)="changed.emit()" />
  `,
})
export class StudyAttachments {
  private service = inject(StudyAttachmentsService);
  private lookups = inject(StudyLookupsService);
  private panel = viewChild(AttachmentsPanel);

  ownerType = input.required<StudyOwnerType>();
  ownerId = input.required<number>();
  /** رفع وحذف: صلاحية تعديل صاحب المرفق وأن لا يكون ملغى (الخادم يتحقق من جديد) */
  canWrite = input(false);
  /** سبب يمنع حذف آخر مرفق (مخطط بانتظار المراجعة، 2026-12-10) */
  keepLastFile = input<string | null>(null);
  /** أُضيف مرفق أو حُذف — ليُحدَّث سجل الدراسة */
  changed = output<void>();

  types = signal<StudyLookup[] | null>(null);
  typesError = signal('');
  private typesRequested = false;

  source = computed<AttachmentsSource<StudyAttachment>>(() => {
    const ownerType = this.ownerType();
    const ownerId = this.ownerId();
    return {
      list: () => this.service.list(ownerType, ownerId),
      upload: (file, typeId) => this.service.upload(ownerType, ownerId, typeId, file),
      remove: (id) => this.service.remove(id),
      previewBlob: (id) => this.service.previewBlob(id),
      download: (file, onProgress, signal) => this.service.download(file, onProgress, signal),
      kindName: (file) => file.attachmentTypeName,
    };
  });

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload('studies', () => this.load());
    effect(() => {
      if (this.canWrite() && !this.typesRequested) untracked(() => this.loadTypes());
    });
  }

  /** المرفقات المعروضة: صفحة المخطط تعرف منها هل رُفع ملفه */
  items = computed(() => this.panel()?.items() ?? []);

  load() {
    this.panel()?.load();
  }

  private loadTypes() {
    this.typesRequested = true;
    this.lookups.lookup('attachmentTypes', true).subscribe({
      next: (list) => this.types.set(list),
      error: (e) => this.typesError.set(errorMessage(e, 'تعذر تحميل أنواع المرفقات')),
    });
  }
}
