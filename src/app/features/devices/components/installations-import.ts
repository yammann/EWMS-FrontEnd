import { Component, inject, input, output, signal } from '@angular/core';
import { DeviceService, saveBlob } from '../data-access/device.service';
import { ImportReport } from '../data-access/device.models';
import { Department } from '@core/models/ewms.models';
import { Modal } from '@shared/ui/modal';
import { Alert } from '@shared/ui/alert';
import { trackRequest } from '@shared/ui/track-request';
import { Icon } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { ActionButton } from '@shared/ui/action-button';

/**
 * استيراد التركيبات من Excel: تنزيل القالب ← اختيار الملف ← معاينة (لا يُحفظ شيء) ← «استيراد الأسطر الصالحة».
 * الموقع يجب أن يكون موجوداً، والجهاز الجديد يُضاف إلى الكتالوج (قرار المستخدم 2026-10-05).
 */
@Component({
  selector: 'app-installations-import',
  imports: [ActionButton, SearchSelect, SelectOption, Alert, Modal, Icon],
  templateUrl: './installations-import.html',
  styles: [
    `
    .steps { margin: 0; padding-inline-start: 20px; display: grid; gap: 4px; font-size: var(--text-base); color: var(--ink-600); }
    .link-btn { display: inline; min-height: 0; padding: 0; border: 0; background: none; color: var(--brand-700); font-weight: 700; text-decoration: underline; box-shadow: none; }
    .link-btn:hover { transform: none; box-shadow: none; }
    .summary { display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 10px 12px; border-radius: var(--radius-md); background: var(--fill); font-size: var(--text-base); }
    .summary .ok { color: var(--brand-800); } .summary .bad { color: var(--danger-700); }
    table { min-width: 0; }
    tr.rejected td { color: var(--danger-700); }
    .table-wrap { max-height: 320px; overflow: auto; }
  `,
  ],
})
export class InstallationsImport {
  private service = inject(DeviceService);
  imported = output<number>();
  closed = output<void>();
  /** أقسام يمكن تسجيل الأسطر باسمها (لمن يختار القسم) — فارغة = قسم المستورد */
  departments = input<Department[]>([]);
  departmentId = signal(0);

  file = signal<File | null>(null);
  report = signal<ImportReport | null>(null);
  busy = signal(false);
  error = signal('');

  template() {
    this.service.importTemplate().subscribe({
      next: (blob) => saveBlob(blob, 'قالب-استيراد-التركيبات.xlsx'),
      error: (e) => this.error.set(e.message),
    });
  }

  picked(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.file.set(file);
    this.report.set(null);
    this.error.set('');
    if (file) this.send(true);
  }

  commit() {
    this.send(false);
  }

  /** تغيير القسم يعيد المعاينة (الأسطر ستُسجَّل باسمه) */
  setDepartment(id: number) {
    this.departmentId.set(id);
    if (this.file()) this.send(true);
  }

  private send(dryRun: boolean) {
    const file = this.file();
    if (!file) return;
    trackRequest(
      this.service.importInstallations(file, dryRun, this.departmentId() || null),
      this.busy,
      this.error,
      (r) => {
        this.report.set(r);
        if (!dryRun) this.imported.emit(r.imported);
      },
    );
  }
}
