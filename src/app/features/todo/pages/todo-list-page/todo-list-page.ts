import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { Observable } from 'rxjs';
import { ToDoService } from '../../data-access/todo.service';
import { AuthService } from '@core/services/auth.service';
import { AppPermission } from '@core/constants/access';
import {
  TODO_COLORS,
  TODO_LIMITS,
  TODO_PAGE_SIZE,
  ToDoItem,
  ToDoList,
  importantFirst,
  todoColor,
} from '../../data-access/todo.models';
import { Pagination } from '@core/utils/pagination';
import { Pager } from '@shared/ui/pager';
import { ConfirmService } from '@shared/ui/confirm.service';
import { ToastService } from '@shared/ui/toast.service';
import { StatTile } from '@shared/ui/stat-tile';
import { TodoListDialog } from '../../components/todo-list-dialog';
import { TodoItemDialog } from '../../components/todo-item-dialog';
import { TodoBulkDialog } from '../../components/todo-bulk-dialog';
import { Alert } from '@shared/ui/alert';
import { Icon, iconFor } from '@shared/ui/icon';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { liveReload } from '@core/services/live-reload';
import { DAY_MS } from '@core/utils/format';

import { DateInput } from '@shared/ui/date-input';
import { isBeforeAppMinDate } from '@core/constants/dates';
type Filter = 'all' | 'today' | 'tomorrow' | 'late' | 'done' | 'important';
type Sort = 'manual' | 'due';
interface DueLabel {
  text: string;
  kind: 'late' | 'today' | 'soon' | '';
}

const startOfToday = () => new Date().setHours(0, 0, 0, 0);
const dayOf = (iso: string) => new Date(iso).setHours(0, 0, 0, 0);

/**
 * قائمة واحدة بتصميم «لوحة المهام اليومية»: رأس بأيقونة وتاريخ ونسبة الإنجاز، شريط أرقام، حبّات فلاتر بأعدادها،
 * وشبكة بطاقات (3 أعمدة) ببطاقة إضافة منقّطة في أولها (قرار المستخدم 2026-10-13)، 15 بنداً في الصفحة، والهامة أولاً دائماً.
 * البحث والترتيب يعملان على ما حمّله الخادم، والسحب مع الترتيب اليدوي دون تصفية (داخل مجموعة الهامة أو البقية).
 * كل عملية تُرجع القائمة كاملة فتحلّ محل الحالة المحلية؛ والتعليم والترتيب متفائلان.
 */
@Component({
  selector: 'app-todo-list-page',
  imports: [
    DateInput,
    SearchSelect,
    SelectOption,
    Alert,
    FormsModule,
    RouterLink,
    DatePipe,
    CdkDropList,
    CdkDrag,
    CdkDragHandle,
    Icon,
    StatTile,
    Pager,
    TodoListDialog,
    TodoItemDialog,
    TodoBulkDialog,
  ],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../styles/todo.scss',
    '../../styles/todo-cards.scss',
  ],
  templateUrl: './todo-list-page.html',
  styles: [
    `
    .page { gap: 20px; }
    .empty-state { text-align: center; }
    /* لون البند: شريط جانبي بلونه وصبغة خفيفة (يتقدّم على شريط «مهم»؛ النجمة تبقى علامة الأهمية) */
    .t-card.colored { border-inline-start: 4px solid var(--item-color); background: color-mix(in srgb, var(--item-color) 7%, var(--surface)); }
    .t-card.colored.done { background: var(--ink-50); }
    .t-colors { gap: 6px; }
    .t-swatch { width: 22px; height: 22px; min-height: 0; padding: 0; border-radius: 50%; border: 2px solid var(--surface); box-shadow: none; }
    .t-swatch.on { outline: 2px solid var(--ink-900); outline-offset: 1px; }
    .t-swatch:hover:not(:disabled) { transform: none; box-shadow: none; filter: brightness(.95); }
  `,
  ],
})
export class TodoListPage {
  iconFor = iconFor;
  private service = inject(ToDoService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private confirm = inject(ConfirmService);
  private toast = inject(ToastService);

  limits = TODO_LIMITS;
  colors = TODO_COLORS;
  colorOf = todoColor;
  /** التاريخ بالعربية وأرقام لاتينية (كبقية الواجهة) */
  dateText = new Date().toLocaleDateString('ar-u-nu-latn', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  list = signal<ToDoList | null>(null);
  error = signal('');
  busy = signal(false);
  formOpen = signal(false);
  editingItem = signal<ToDoItem | null>(null);
  bulkOpen = signal(false);
  bulkText = signal('');
  filter = signal<Filter>('all');
  sort = signal<Sort>('manual');
  setSort(value: string) {
    this.sort.set(value as Sort);
  }
  search = signal('');
  adding = signal(false);
  newTitle = '';
  newDue = '';
  newImportant = false;
  newColor = '';

  /** صلاحية التعديل، والقائمة غير مؤرشفة */
  editable = computed(
    () => this.auth.hasPermission(AppPermission.EditToDoList) && !this.list()?.isArchived,
  );
  canEdit = computed(() => this.auth.hasPermission(AppPermission.EditToDoList));
  /** السحب مع الترتيب اليدوي الكامل فقط (التصفية والبحث والفرز تغيّر ما يُرى فلا يصحّ ترتيبه) */
  canDrag = computed(
    () =>
      this.editable() &&
      this.filter() === 'all' &&
      !this.search().trim() &&
      this.sort() === 'manual',
  );

  private matches = (i: ToDoItem, f: Filter) => {
    switch (f) {
      case 'today':
        return !i.isDone && !!i.dueDate && dayOf(i.dueDate) === startOfToday();
      case 'tomorrow':
        return !i.isDone && !!i.dueDate && dayOf(i.dueDate) === startOfToday() + DAY_MS;
      case 'late':
        return i.isOverdue;
      case 'done':
        return i.isDone;
      case 'important':
        return i.isImportant && !i.isDone;
      default:
        return true;
    }
  };
  filterList = computed(() => {
    const items = this.list()?.items ?? [];
    const labels: [Filter, string][] = [
      ['all', 'الكل'],
      ['today', 'اليوم'],
      ['tomorrow', 'غداً'],
      ['late', 'متأخرة'],
      ['important', 'الهامة'],
      ['done', 'المكتملة'],
    ];
    return labels.map(([key, label]) => ({
      key,
      label,
      count: items.filter((i) => this.matches(i, key)).length,
    }));
  });
  importantOpen = computed(
    () => (this.list()?.items ?? []).filter((i) => i.isImportant && !i.isDone).length,
  );
  visible = computed(() => {
    const q = this.search().trim().toLowerCase();
    let items = (this.list()?.items ?? []).filter(
      (i) =>
        this.matches(i, this.filter()) &&
        (!q || i.title.toLowerCase().includes(q) || i.note.toLowerCase().includes(q)),
    );
    if (this.sort() === 'due')
      items = [...items].sort(
        (a, b) =>
          (a.dueDate ? dayOf(a.dueDate) : Infinity) - (b.dueDate ? dayOf(b.dueDate) : Infinity),
      );
    return importantFirst(items);
  });
  /** 15 بنداً في الصفحة؛ بطاقة الإضافة أول كل صفحة */
  pager = new Pagination(() => this.visible(), { size: TODO_PAGE_SIZE, sizes: [TODO_PAGE_SIZE] });
  percent = computed(() => {
    const l = this.list();
    return l?.itemsTotal ? Math.round((100 * l.itemsDone) / l.itemsTotal) : 0;
  });

  constructor() {
    // التحديث اللحظي: أي حفظ من أي مستخدم في هذه المجالات يعيد تحميل الصفحة
    liveReload(
      'todo',
      () => {
        const id = this.list()?.id;
        if (id && !this.busy()) this.load(id);
      },
      { keys: () => (this.list() ? [`ToDoList:${this.list()!.id}`] : []) },
    );
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((p) => this.load(Number(p.get('id'))));
  }

  private load(id: number) {
    this.error.set('');
    this.service.get(id).subscribe({
      next: (l) => this.list.set(l),
      error: (e) => {
        this.list.set(null);
        this.error.set(e.message);
      },
    });
  }

  /** ينفّذ عملية تُرجع القائمة المحدَّثة */
  private run(request: Observable<ToDoList>, after?: (l: ToDoList) => void, onError?: () => void) {
    this.busy.set(true);
    this.error.set('');
    request.subscribe({
      next: (l) => {
        this.busy.set(false);
        this.list.set(l);
        after?.(l);
        // لو فرغ الفلتر الحالي (آخر بند منجز مثلاً) نعود إلى «الكل»
        if (this.filter() !== 'all' && !this.visible().length && !this.search().trim())
          this.filter.set('all');
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(e.message);
        onError?.();
      },
    });
  }

  /** نص الموعد ولونه: متأخر N أيام / اليوم / غداً / التاريخ */
  dueLabel(item: ToDoItem): DueLabel | null {
    if (!item.dueDate) return null;
    const days = Math.round((dayOf(item.dueDate) - startOfToday()) / DAY_MS);
    if (days < 0) return { text: days === -1 ? 'متأخر يوماً' : `متأخر ${-days} أيام`, kind: 'late' };
    if (days === 0) return { text: 'اليوم', kind: 'today' };
    if (days === 1) return { text: 'غداً', kind: 'soon' };
    return { text: item.dueDate.slice(5, 10).replace('-', '/'), kind: '' };
  }

  startAdd() {
    if (!this.editable()) return;
    this.adding.set(true);
    setTimeout(() => {
      const input = document.getElementById('todo-new') as HTMLInputElement | null;
      input?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      input?.focus();
    });
  }

  cancelAdd() {
    this.adding.set(false);
    this.newTitle = '';
    this.newDue = '';
    this.newImportant = false;
    this.newColor = '';
  }

  add() {
    const l = this.list(),
      title = this.newTitle.trim();
    if (!l || !title || this.busy() || isBeforeAppMinDate(this.newDue)) return;
    // تبقى بطاقة الإضافة مفتوحة لإدخال بند تلو آخر
    // البند الجديد يُضاف أولاً (بجانب بطاقة الإضافة)، فنعود إلى الصفحة الأولى لرؤيته
    this.run(
      this.service.addItem(l.id, {
        title,
        dueDate: this.newDue || null,
        isImportant: this.newImportant,
        color: this.newColor,
      }),
      () => {
        this.newTitle = '';
        this.newDue = '';
        this.newImportant = false;
        this.newColor = '';
        this.pager.go(1);
        setTimeout(() => document.getElementById('todo-new')?.focus());
      },
    );
  }

  /** لصق نص متعدد الأسطر في خانة الإضافة يفتح نافذة الإضافة الجماعية بدل لصقه بند واحد */
  onPaste(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text') ?? '';
    if (/\r?\n/.test(text.trim())) {
      event.preventDefault();
      this.openBulk(text);
    }
  }

  openBulk(text: string) {
    this.bulkText.set(text);
    this.bulkOpen.set(true);
  }
  bulkSaved(l: ToDoList) {
    this.bulkOpen.set(false);
    this.list.set(l);
    this.pager.go(1);
    this.toast.success('أُضيفت البنود');
  }

  open(item: ToDoItem) {
    if (this.editable()) this.editingItem.set(item);
  }

  toggle(item: ToDoItem) {
    const l = this.list();
    if (!l || this.busy()) return;
    const done = !item.isDone;
    // تحديث متفائل (إلا المتكرر: يقرر الخادم موعده التالي) ثم استبدال الحالة بما يعيده
    if (!item.repeat)
      this.list.set({
        ...l,
        itemsDone: l.itemsDone + (done ? 1 : -1),
        items: l.items.map((i) => (i.id === item.id ? { ...i, isDone: done } : i)),
      });
    this.run(
      this.service.updateItem(item.id, { isDone: done }),
      (updated) => {
        const now = updated.items.find((i) => i.id === item.id);
        if (done && item.repeat && now && !now.isDone && now.dueDate)
          this.toast.success(`«${item.title}» يعود في ${now.dueDate.slice(0, 10)}`);
      },
      () => this.list.set(l),
    );
  }

  replaced(l: ToDoList) {
    this.editingItem.set(null);
    this.list.set(l);
  }

  async remove(item: ToDoItem) {
    if (!(await this.confirm.ask(`حذف البند «${item.title}»؟`, 'حذف'))) return;
    this.run(this.service.deleteItem(item.id));
  }

  async clearDone() {
    const l = this.list();
    if (!l || !(await this.confirm.ask(`حذف ${l.itemsDone} بنداً منجزاً من القائمة؟`, 'مسح'))) return;
    this.run(this.service.clearDone(l.id), () => this.toast.success('تم مسح البنود المنجزة'));
  }

  /**
   * السحب داخل الصفحة: الفهرسان نسبة إلى بنود الصفحة، فيُحوَّلان إلى الترتيب الكامل (الهامة أولاً) ويُحصر البند في مجموعته
   * (لا تُسحب هامة بين غير الهامة ولا العكس — العرض يعيدها لمجموعتها دائماً). يُرسل الترتيب الكامل كما يتوقعه الخادم.
   */
  drop(event: CdkDragDrop<ToDoItem[]>) {
    const l = this.list();
    if (!l || event.previousIndex === event.currentIndex || !this.canDrag()) return;
    const items = importantFirst(l.items);
    const offset = (this.pager.page() - 1) * this.pager.size();
    const from = offset + event.previousIndex;
    const important = items.filter((i) => i.isImportant && !i.isDone).length;
    const moving = items[from];
    if (!moving) return;
    const first = moving.isImportant && !moving.isDone;
    const to = Math.min(
      first ? important - 1 : items.length - 1,
      Math.max(first ? 0 : important, offset + event.currentIndex),
    );
    if (to === from) return;
    moveItemInArray(items, from, to);
    this.list.set({ ...l, items }); // متفائل
    this.run(
      this.service.reorder(
        l.id,
        items.map((i) => i.id),
      ),
      undefined,
      () => this.load(l.id),
    );
  }

  /** بديل السحب من لوحة المفاتيح: الأسهم على مقبض البند تنقله خطوة (RTL: اليمين/الأعلى قبله، اليسار/الأسفل بعده) */
  nudge(event: KeyboardEvent, index: number) {
    const steps: Record<string, number> = {
      ArrowUp: -1,
      ArrowRight: -1,
      ArrowDown: 1,
      ArrowLeft: 1,
    };
    const delta = steps[event.key];
    if (!delta) return;
    event.preventDefault();
    const id = this.pager.items()[index]?.id;
    this.drop({ previousIndex: index, currentIndex: index + delta } as CdkDragDrop<ToDoItem[]>);
    // نقل العنصر في الصفحة يُفقده التركيز: يعود إلى مقبضه في مكانه الجديد
    setTimeout(() => document.querySelector<HTMLElement>(`.t-grip[data-grip="${id}"]`)?.focus());
  }

  renamed(updated: ToDoList) {
    this.formOpen.set(false);
    this.toast.success('تم حفظ التعديلات');
    const l = this.list();
    if (l)
      this.list.set({
        ...l,
        name: updated.name,
        description: updated.description,
        color: updated.color,
        icon: updated.icon,
      });
  }
}
