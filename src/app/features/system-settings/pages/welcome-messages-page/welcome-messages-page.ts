import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { NotificationService } from '@core/services/notification.service';
import { utcDate } from '@core/utils/format';
import { Pagination } from '@core/utils/pagination';
import { AdminHeader } from '@shared/ui/admin-header';
import { Alert } from '@shared/ui/alert';
import { CrudPage } from '@shared/ui/crud-page';
import { FormActions } from '@shared/ui/form-actions';
import { Icon } from '@shared/ui/icon';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { RowActions } from '@shared/ui/row-actions';
import { StatTile } from '@shared/ui/stat-tile';
import {
  WELCOME_DEFAULT_TITLE, WELCOME_MESSAGE_MAX, WELCOME_NAME_TOKEN, WELCOME_TITLE_MAX,
  WelcomeMessage, WelcomeMessageBody, welcomeAsSeen
} from '../../data-access/welcome-message.models';
import { WelcomeMessageService } from '../../data-access/welcome-message.service';

/**
 * الرسائل الترحيبية (قرار المستخدم 2026-12-03؛ في قسم «الإدارة» من القائمة): مع كل تسجيل دخول يختار الخادم رسالة
 * عشوائية من المفعّلة وتظهر للمستخدم كإشعار منبثق. النمط الموحّد لصفحات الإدارة (CrudPage).
 */
@Component({
  selector: 'app-welcome-messages-page',
  imports: [Icon, Alert, RowActions, StatTile, AdminHeader, ReactiveFormsModule, Modal, Pager, FormActions, DatePipe],
  templateUrl: './welcome-messages-page.html',
  styleUrls: ['../../../../shared/styles/entity-cell.scss', './welcome-messages-page.scss']
})
export class WelcomeMessagesPage {
  private service = inject(WelcomeMessageService);
  private auth = inject(AuthService);
  private notifications = inject(NotificationService);

  canCreate = computed(() => this.auth.hasPermission(AppPermission.CreateWelcomeMessage));
  canEdit = computed(() => this.auth.hasPermission(AppPermission.EditWelcomeMessage));
  canDelete = computed(() => this.auth.hasPermission(AppPermission.DeleteWelcomeMessage));

  readonly nameToken = WELCOME_NAME_TOKEN;
  readonly defaultTitle = WELCOME_DEFAULT_TITLE;
  readonly titleMax = WELCOME_TITLE_MAX;
  readonly messageMax = WELCOME_MESSAGE_MAX;
  utc = utcDate;

  form = inject(FormBuilder).nonNullable.group({
    title: ['', Validators.maxLength(WELCOME_TITLE_MAX)],
    message: ['', [Validators.required, Validators.maxLength(WELCOME_MESSAGE_MAX)]],
    isActive: [true]
  });

  crud = new CrudPage<WelcomeMessage, WelcomeMessageBody, WelcomeMessage>({
    load: () => this.service.getAll(),
    create: b => this.service.create(b),
    update: (id, b) => this.service.update(id, b),
    remove: m => this.service.delete(m.id),
    can: { create: this.canCreate, edit: this.canEdit, delete: this.canDelete },
    onOpen: m => this.form.reset({ title: m?.title ?? '', message: m?.message ?? '', isActive: m?.isActive ?? true }),
    messages: {
      saved: (_, mode) => mode === 'create' ? 'تمت إضافة الرسالة الترحيبية' : 'تم حفظ الرسالة الترحيبية',
      deleted: 'تم حذف الرسالة الترحيبية', plural: 'الرسائل الترحيبية', confirmLabel: 'تأكيد الحذف',
      confirmDelete: m => `حذف الرسالة «${this.short(m.message)}»؟ لا يمكن التراجع عن هذا الإجراء.`
    }
  });

  messages = this.crud.items;
  pager = new Pagination(() => this.messages());

  stats = computed(() => {
    const all = this.messages();
    const active = all.filter(m => m.isActive).length;
    return { total: all.length, active, inactive: all.length - active, personal: all.filter(m => this.hasName(m)).length };
  });

  title(mode: 'create' | 'edit') { return mode === 'create' ? 'رسالة ترحيبية جديدة' : 'تعديل الرسالة الترحيبية'; }
  hasName(m: Pick<WelcomeMessage, 'title' | 'message'>) { return (m.title + m.message).includes(WELCOME_NAME_TOKEN); }
  short(text: string) { return text.length > 40 ? text.slice(0, 40) + '…' : text; }

  /** يضيف «{الاسم}» في موضع المؤشر داخل نص الرسالة */
  insertName(box: HTMLTextAreaElement) {
    const control = this.form.controls.message;
    const value = control.value;
    const start = box.selectionStart ?? value.length;
    const end = box.selectionEnd ?? start;
    control.setValue(value.slice(0, start) + WELCOME_NAME_TOKEN + value.slice(end));
    control.markAsDirty();
    const caret = start + WELCOME_NAME_TOKEN.length;
    setTimeout(() => { box.focus(); box.setSelectionRange(caret, caret); });
  }

  /** يعرض الرسالة كما ستظهر عند الدخول (باسمي أنا) */
  preview(m: Pick<WelcomeMessage, 'title' | 'message'>) {
    const seen = welcomeAsSeen(m, this.auth.currentUser()?.fullName ?? '');
    this.notifications.showWelcome(seen.title, seen.message);
  }

  previewForm() {
    const v = this.form.getRawValue();
    if (v.message.trim()) this.preview(v);
  }

  save() {
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const message = v.message.trim();
    if (!message) return this.crud.fail('أدخل نص الرسالة');
    this.crud.save({ title: v.title.trim(), message, isActive: v.isActive });
  }
}
