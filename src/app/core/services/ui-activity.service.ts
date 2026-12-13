import { Injectable, computed, signal } from '@angular/core';

/**
 * حالة تفاعل المستخدم التي لا يجوز أن تتغيّر البيانات تحتها: نافذة منبثقة مفتوحة (نموذج تعديل، تأكيد…).
 * النافذة الموحّدة (shared/ui/modal) تسجّل فتحها وإغلاقها هنا، ومن يحتاج الحالة (liveReload) يقرأ الإشارة
 * — core لا يعتمد على shared/ui، فالاتجاه من النافذة إلى هنا.
 */
@Injectable({ providedIn: 'root' })
export class UiActivityService {
  private modals = signal(0);
  /** توجد نافذة منبثقة مفتوحة الآن */
  readonly modalOpen = computed(() => this.modals() > 0);

  modalOpened() {
    this.modals.update((n) => n + 1);
  }
  modalClosed() {
    this.modals.update((n) => Math.max(0, n - 1));
  }
}
