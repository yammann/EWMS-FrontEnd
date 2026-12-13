import { Component, inject, input, signal } from '@angular/core';
import { DeviceService } from '../data-access/device.service';
import { ToastService } from '@shared/ui/toast.service';
import { Icon } from '@shared/ui/icon';

/**
 * كلمة سر التركيب عند الطلب فقط: لا تصل مع القوائم، تُجلب بالضغط على «إظهار» أو «نسخ» (صلاحية RevealDevicePasswords)
 * ويُسجَّل كل إظهار ونسخ في سجل التركيب. من لا يملك الصلاحية يرى «مخفية».
 */
@Component({
  selector: 'app-device-password',
  imports: [Icon],
  template: `
    @if (!hasPassword()) { <span class="muted-cell">—</span> }
    @else if (!access().canRevealPasswords) { <span class="muted-cell" title="إظهار كلمات السر يحتاج صلاحية خاصة">مخفية <app-icon name="lock" [size]="13" /></span> }
    @else {
      <span class="secret">
        <span class="mono">{{ value() ?? '••••••••' }}</span>
        <button type="button" class="icon-btn-sm" (click)="toggle()" [disabled]="busy()"
                [attr.aria-label]="value() ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'" [attr.aria-pressed]="!!value()"><app-icon [name]="value() ? 'eyeSlash' : 'eye'" /></button>
        <button type="button" class="icon-btn-sm" (click)="copy()" [disabled]="busy()" aria-label="نسخ كلمة السر" title="نسخ كلمة السر"><app-icon name="copy" /></button>
      </span>
    }`,
})
export class DevicePassword {
  private service = inject(DeviceService);
  private toast = inject(ToastService);
  access = this.service.access;

  installationId = input.required<number>();
  hasPassword = input(true);
  value = signal<string | null>(null);
  busy = signal(false);

  toggle() {
    if (this.value()) {
      this.value.set(null);
      return;
    }
    this.busy.set(true);
    this.service.revealPassword(this.installationId(), false).subscribe({
      next: (p) => {
        this.busy.set(false);
        this.value.set(p);
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.error(e.message);
      },
    });
  }

  copy() {
    this.busy.set(true);
    this.service.revealPassword(this.installationId(), true).subscribe({
      next: (p) => {
        this.busy.set(false);
        this.toast.copy(p, 'كلمة السر');
      },
      error: (e) => {
        this.busy.set(false);
        this.toast.error(e.message);
      },
    });
  }
}
