import { Component, inject, input, signal } from '@angular/core';
import { fileSize } from '@core/utils/file-size';
import { ActionButton } from '@shared/ui/action-button';
import { errorMessage } from '@shared/ui/error-message';
import { ToastService } from '@shared/ui/toast.service';
import { StudyDrawingsService } from '../../data-access/study-drawings.service';
import { DrawingKind } from '../../data-access/studies.models';

/**
 * يفتح رابط تنزيل قصير العمر بالتنقل (عنصر <a> يُنقر ثم يُزال): يكتب المتصفح الملف إلى القرص ويعرض تقدّمه في قائمة
 * التنزيلات، بلا تحميله في الذاكرة. بلا download ولا اسم (الخادم يرسل Content-Disposition بالاسم العربي)، ولا نافذة جديدة.
 */
export function openDownloadLink(url: string) {
  const a = document.createElement('a');
  a.href = url;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * «تنزيل كل المخططات (ZIP)» (2026-12-10): كل مخططات المشروع عدا المرفوضة بملفاتها، وللمعماري نسخته المطبوعة وحدها.
 * خطوتان: StudyDrawings/ZipLink (مع JWT) يعيد رابطاً صلاحيته دقيقتان، ثم يُفتح فوراً (الملف قد يبلغ غيغابايتات فلا يمرّ بـ HttpClient).
 * الرابط مرتبط بالمستخدم وجلسته: لا يُحفظ ولا يُعرض. الزر في انتظار أثناء طلب الرابط فقط. يظهر لمن يرى المخططات أو مكتب
 * الطباعة والأرشفة (يقرّر ذلك المستدعي). kind = نوع واحد (فلتر الصفحة المفعَّل).
 */
@Component({
  selector: 'app-study-drawings-zip-button',
  imports: [ActionButton],
  template: `
    <button type="button" [class]="'btn ' + (ghost() ? 'btn-ghost ' : '') + (small() ? 'btn-sm' : '')" appAction="download" [iconSize]="small() ? 15 : 16"
            [busy]="busy()" busyLabel="جارٍ تجهيز الرابط…" [disabled]="busy()" (click)="download()">
      {{ kind() ? 'تنزيل مخططات هذا النوع (ZIP)' : 'تنزيل كل المخططات (ZIP)' }}
    </button>
  `,
})
export class StudyDrawingsZipButton {
  private service = inject(StudyDrawingsService);
  private toast = inject(ToastService);

  projectId = input.required<number>();
  kind = input<DrawingKind | null>(null);
  ghost = input(true);
  small = input(false);

  busy = signal(false);

  download() {
    if (this.busy()) return;
    this.busy.set(true);
    this.service.zipLink(this.projectId(), this.kind()).subscribe({
      next: (link) => {
        this.busy.set(false);
        openDownloadLink(link.url);
        this.toast.success(
          `سيُنزَّل ${link.fileCount} ملفاً بحجم ${fileSize(link.totalSize)} في ملف واحد — تابع التقدّم في تنزيلات المتصفح`,
          'download',
        );
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.error(errorMessage(e, 'تعذّر تجهيز ملف المخططات'));
      },
    });
  }
}
