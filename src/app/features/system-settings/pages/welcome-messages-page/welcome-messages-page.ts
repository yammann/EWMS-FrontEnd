import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppPermission } from '@core/constants/access';
import { AuthService } from '@core/services/auth.service';
import { Pagination } from '@core/utils/pagination';
import { searchMatcher } from '@core/utils/text-search';
import { ListSearch } from '@shared/ui/list-search';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { AdminHeader } from '@shared/ui/admin-header';
import { Alert } from '@shared/ui/alert';
import { CrudPage } from '@shared/ui/crud-page';
import { FormActions } from '@shared/ui/form-actions';
import { Icon } from '@shared/ui/icon';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { RowActions } from '@shared/ui/row-actions';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { StatTile } from '@shared/ui/stat-tile';
import {
  ALL_DAYS_MASK,
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  MessageCategory,
  MessageSeason,
  PERIOD_LABELS,
  SEASON_LABELS,
  WEEK_DAYS,
  WorkdayCompanion,
  WorkdayPeriod,
  daysLabel,
} from '@features/workday';
import {
  WELCOME_DEFAULT_TITLE,
  WELCOME_MESSAGE_MAX,
  WELCOME_NAME_TOKEN,
  WELCOME_SOURCE_MAX,
  WELCOME_TITLE_MAX,
  WelcomeMessage,
  WelcomeMessageBody,
  welcomeAsSeen,
} from '../../data-access/welcome-message.models';
import { WelcomeMessageService } from '../../data-access/welcome-message.service';
import { EmptyState } from '@shared/ui/empty-state';

const enumValues = <T extends number>(labels: Record<T, string>) =>
  (Object.keys(labels).map(Number) as T[]).map((id) => ({ id, label: labels[id] }));

/**
 * رسائل الدوام (كانت «الرسائل الترحيبية»؛ توسّعت 2026-12-06): لكل رسالة فترة من اليوم وتصنيف وأيام وموسم.
 * رسائل «عند تسجيل الدخول» يختار منها الخادم واحدة عند كل دخول، والبقية يعرضها رفيق الدوام في وسط الشريط العلوي
 * حسب الوقت. رسائل مكتبة النظام تُعدَّل وتُعطَّل ولا تُحذف. النمط الموحّد لصفحات الإدارة (CrudPage).
 */
@Component({
  selector: 'app-welcome-messages-page',
  imports: [
    EmptyState,
    Icon,
    Alert,
    RowActions,
    StatTile,
    AdminHeader,
    ReactiveFormsModule,
    Modal,
    Pager,
    FormActions,
    DatePipe,
    UtcPipe,
    ListSearch,
    SearchSelect,
    SelectOption,
  ],
  templateUrl: './welcome-messages-page.html',
  styleUrls: ['../../../../shared/styles/entity-cell.scss', './welcome-messages-page.scss'],
})
export class WelcomeMessagesPage {
  private service = inject(WelcomeMessageService);
  private auth = inject(AuthService);
  private companion = inject(WorkdayCompanion);

  canCreate = computed(() => this.auth.hasPermission(AppPermission.CreateWelcomeMessage));
  canEdit = computed(() => this.auth.hasPermission(AppPermission.EditWelcomeMessage));
  canDelete = computed(() => this.auth.hasPermission(AppPermission.DeleteWelcomeMessage));

  readonly nameToken = WELCOME_NAME_TOKEN;
  readonly defaultTitle = WELCOME_DEFAULT_TITLE;
  readonly titleMax = WELCOME_TITLE_MAX;
  readonly messageMax = WELCOME_MESSAGE_MAX;
  readonly sourceMax = WELCOME_SOURCE_MAX;
  readonly periods = enumValues(PERIOD_LABELS);
  readonly categories = enumValues(CATEGORY_LABELS);
  readonly seasons = enumValues(SEASON_LABELS);
  readonly weekDays = WEEK_DAYS;
  readonly categoryIcon = CATEGORY_ICONS;
  readonly periodLabel = PERIOD_LABELS;
  readonly categoryLabel = CATEGORY_LABELS;
  readonly daysLabel = daysLabel;
  readonly Login = WorkdayPeriod.Login;

  form = inject(FormBuilder).nonNullable.group({
    title: ['', Validators.maxLength(WELCOME_TITLE_MAX)],
    message: ['', [Validators.required, Validators.maxLength(WELCOME_MESSAGE_MAX)]],
    isActive: [true],
    period: [WorkdayPeriod.WorkStart as WorkdayPeriod],
    category: [MessageCategory.Greeting as MessageCategory],
    daysOfWeek: [0],
    season: [MessageSeason.Any as MessageSeason],
    source: ['', Validators.maxLength(WELCOME_SOURCE_MAX)],
  });

  crud = new CrudPage<WelcomeMessage, WelcomeMessageBody, WelcomeMessage>({
    live: 'settings',
    load: () => this.service.getAll(),
    create: (b) => this.service.create(b),
    update: (id, b) => this.service.update(id, b),
    remove: (m) => this.service.delete(m.id),
    can: { create: this.canCreate, edit: this.canEdit, delete: this.canDelete },
    onOpen: (m) =>
      this.form.reset({
        title: m?.title ?? '',
        message: m?.message ?? '',
        isActive: m?.isActive ?? true,
        period: m?.period ?? this.filterPeriod() ?? WorkdayPeriod.WorkStart,
        category: m?.category ?? this.filterCategory() ?? MessageCategory.Greeting,
        daysOfWeek: m?.daysOfWeek ?? 0,
        season: m?.season ?? MessageSeason.Any,
        source: m?.source ?? '',
      }),
    messages: {
      saved: (_, mode) => (mode === 'create' ? 'تمت إضافة الرسالة' : 'تم حفظ الرسالة'),
      deleted: 'تم حذف الرسالة',
      plural: 'رسائل الدوام',
      confirmLabel: 'تأكيد الحذف',
      confirmDelete: (m) =>
        `حذف الرسالة «${this.short(m.message)}»؟ لا يمكن التراجع عن هذا الإجراء.`,
    },
  });

  messages = this.crud.items;

  /* الفلاتر: الفترة والتصنيف والحالة والبحث */
  filterPeriod = signal<WorkdayPeriod | null>(null);
  filterCategory = signal<MessageCategory | null>(null);
  filterStatus = signal<'all' | 'active' | 'inactive'>('all');
  query = signal('');

  filtered = computed(() => {
    const p = this.filterPeriod(),
      c = this.filterCategory(),
      s = this.filterStatus();
    const match = searchMatcher(this.query());
    return this.messages().filter(
      (m) =>
        (p == null || m.period === p) &&
        (c == null || m.category === c) &&
        (s === 'all' || (s === 'active') === m.isActive) &&
        match(m.title, m.message, m.source),
    );
  });
  pager = new Pagination(() => this.filtered());

  stats = computed(() => {
    const all = this.messages();
    const active = all.filter((m) => m.isActive);
    return {
      total: all.length,
      active: active.length,
      inactive: all.length - active.length,
      login: active.filter((m) => m.period === WorkdayPeriod.Login).length,
      library: all.filter((m) => m.isSystem).length,
    };
  });

  /** عدد الرسائل المفعّلة في كل فترة: شريط الفترات أعلى الجدول */
  periodCounts = computed(() => {
    const counts = new Map<WorkdayPeriod, number>();
    for (const m of this.messages())
      if (m.isActive) counts.set(m.period, (counts.get(m.period) ?? 0) + 1);
    return this.periods.map((p) => ({ ...p, count: counts.get(p.id) ?? 0 }));
  });

  title(mode: 'create' | 'edit') {
    return mode === 'create' ? 'رسالة جديدة' : 'تعديل الرسالة';
  }
  short(text: string) {
    return text.length > 40 ? text.slice(0, 40) + '…' : text;
  }
  num(value: string) {
    return value === '' ? null : Number(value);
  }

  /* أيام الأسبوع في النموذج: لا يوم محدد = كل الأيام */
  hasDay(bit: number) {
    const mask = this.form.controls.daysOfWeek.value;
    return mask !== 0 && (mask & bit) !== 0;
  }
  toggleDay(bit: number) {
    const control = this.form.controls.daysOfWeek;
    let mask = control.value ^ bit;
    if (mask === ALL_DAYS_MASK) mask = 0;
    control.setValue(mask);
    control.markAsDirty();
  }
  allDays() {
    this.form.controls.daysOfWeek.setValue(0);
    this.form.controls.daysOfWeek.markAsDirty();
  }

  /** يضيف «{الاسم}» في موضع المؤشر داخل نص الرسالة */
  insertName(box: HTMLTextAreaElement) {
    const control = this.form.controls.message;
    const value = control.value;
    const start = box.selectionStart ?? value.length;
    const end = box.selectionEnd ?? start;
    control.setValue(value.slice(0, start) + WELCOME_NAME_TOKEN + value.slice(end));
    control.markAsDirty();
    const caret = start + WELCOME_NAME_TOKEN.length;
    setTimeout(() => {
      box.focus();
      box.setSelectionRange(caret, caret);
    });
  }

  /** يعرض الرسالة في وسط الشريط العلوي كما ستظهر (باسمي أنا وبحركة تصنيفها) */
  preview(m: Pick<WelcomeMessage, 'title' | 'message' | 'category' | 'source'>) {
    const seen = welcomeAsSeen(m, this.auth.currentUser()?.fullName ?? '');
    this.companion.preview(m.category, seen.title, seen.message, m.source?.trim() || null);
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
    this.crud.save({
      title: v.title.trim(),
      message,
      isActive: v.isActive,
      period: Number(v.period),
      category: Number(v.category),
      daysOfWeek: v.daysOfWeek,
      season: Number(v.season),
      source: v.source.trim() || null,
    });
  }
}
