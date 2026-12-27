import {
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { UiActivityService } from '@core/services/ui-activity.service';
import { Icon } from './icon';

/** النوافذ المفتوحة حالياً (الأعلى في آخر المصفوفة) — Esc يغلق الأعلى فقط */
const openStack: Modal[] = [];
let idSeq = 0;

/** هل توجد نافذة مفتوحة؟ (للعناصر غير المنبثقة التي تستمع لـ Esc مثل لوحة تفاصيل المهمة) */
export const hasOpenModal = () => openStack.length > 0;

/** هل في نافذة مفتوحة نموذج عُدِّل ولم يُحفظ؟ (Angular يضع .ng-dirty على الحقل/النموذج بعد أول تعديل) */
export const hasUnsavedModal = () => openStack.some((modal) => modal.isDirty());

/** على الشاشات اللمسية لا يُفتح الكيبورد تلقائياً بتركيز حقل نصي عند فتح النافذة */
const coarsePointer = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), .ss-trigger:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * نافذة منبثقة موحّدة: خلفية، عنوان، زر إغلاق، Esc، إغلاق بالنقر خارجها، حبس التركيز داخلها،
 * التركيز على أول حقل عند الفتح وإعادته لمكانه عند الإغلاق، ومنع تمرير الصفحة خلفها.
 * المحتوى يُمرَّر كما هو (عادةً &lt;form&gt; فيه .modal-body و .modal-actions — انظر styles.scss).
 *
 * @example
 * @if (formOpen()) {
 *   <app-modal heading="منطقة جديدة" size="lg" [busy]="saving()" (closed)="closeForm()">
 *     <form ...><div class="modal-body">…</div><footer class="modal-actions">…</footer></form>
 *   </app-modal>
 * }
 */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  template: `
    <div class="modal-backdrop" [class.confirm-backdrop]="panelClass() === 'confirm-dialog'" (click)="requestClose()">
      <div #panel [class]="panelClass()" [class.modal-lg]="size() === 'lg'" [attr.role]="role()" aria-modal="true"
           [attr.aria-labelledby]="heading() ? titleId : labelledBy() || null" [attr.aria-describedby]="describedBy() || null" tabindex="-1"
           (click)="$event.stopPropagation()" (keydown.tab)="trapFocus($event)" (keydown.shift.tab)="trapFocus($event)">
        @if (heading()) {
          <header class="modal-header">
            <div>
              @if (kicker()) { <span class="panel-kicker">{{ kicker() }}</span> }
              <h2 [id]="titleId">{{ heading() }}</h2>
              @if (subheading()) { <p class="modal-sub"><bdi>{{ subheading() }}</bdi></p> }
            </div>
            <button type="button" class="modal-close" aria-label="إغلاق" (click)="requestClose()" [disabled]="busy()">
              <app-icon name="xmark" [weight]="2.2" />
            </button>
          </header>
        }
        <ng-content />
      </div>
    </div>`,
  styles: [`.modal-sub { margin: 4px 0 0; font-size: var(--text-sm); color: var(--ink-500); }`],
  host: {
    '(document:keydown.escape)': 'onEscape($event)',
    '(window:beforeunload)': 'onBeforeUnload($event)',
  },
})
export class Modal implements OnDestroy {
  heading = input('');
  kicker = input('');
  /** سطر توضيحي تحت العنوان (كود لاتيني غالباً: يُعزل اتجاهه كي لا تنقلب مقاطعه) */
  subheading = input('');
  size = input<'md' | 'lg'>('md');
  role = input<'dialog' | 'alertdialog'>('dialog');
  /** أثناء الحفظ: لا إغلاق بالنقر خارجها أو Esc */
  busy = input(false);
  /** 'modal' للنماذج، 'confirm-dialog' لنافذة التأكيد الصغيرة */
  panelClass = input<'modal' | 'confirm-dialog'>('modal');
  /** معرّف عنوان النافذة حين لا يُمرَّر heading (مثل نافذة التأكيد التي ترسم عنوانها بنفسها) */
  labelledBy = input('');
  /** معرّف النص الذي يصف النافذة (يقرؤه قارئ الشاشة بعد العنوان) */
  describedBy = input('');

  closed = output<void>();

  protected titleId = `modal-title-${++idSeq}`;
  private panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private returnFocus = document.activeElement as HTMLElement | null;
  /** النافذة المفتوحة تؤجّل التحديث اللحظي للصفحة تحتها (liveReload) حتى تُغلق */
  private activity = inject(UiActivityService);

  constructor() {
    openStack.push(this);
    this.activity.modalOpened();
    document.body.style.overflow = 'hidden';

    afterNextRender(() => {
      const panel = this.panel().nativeElement;
      // الأولوية: [autofocus] ← أول حقل إدخال ← أول عنصر قابل للتركيز (مثل زر في نافذة التأكيد)
      const first =
        panel.querySelector<HTMLElement>('[autofocus]') ??
        panel.querySelector<HTMLElement>(
          'input:not([disabled]):not([type="hidden"]), .ss-trigger:not([disabled]), textarea:not([disabled])',
        ) ??
        panel.querySelector<HTMLElement>(FOCUSABLE);
      // اللمس: حقل نصي مُركَّز يفتح الكيبورد فوق النافذة قبل أن يقرأها المستخدم — التركيز على النافذة نفسها
      const opensKeyboard = !!first?.matches(
        'input:not([type=checkbox]):not([type=radio]), textarea',
      );
      (opensKeyboard && coarsePointer() ? panel : (first ?? panel)).focus();
    });
  }

  /** نموذج داخل النافذة عُدِّل ولم يُحفظ */
  isDirty() {
    return !!this.panel().nativeElement.querySelector('.ng-dirty');
  }

  /** إغلاق التبويب أو تحديث الصفحة والنموذج معدَّل: المتصفح يسأل قبل ضياع ما كُتب */
  protected onBeforeUnload(event: BeforeUnloadEvent) {
    if (!this.isDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  ngOnDestroy() {
    openStack.splice(openStack.indexOf(this), 1);
    this.activity.modalClosed();
    if (!openStack.length) document.body.style.overflow = '';
    this.returnFocus?.focus?.();
  }

  requestClose() {
    if (!this.busy()) this.closed.emit();
  }

  protected onEscape(event: Event) {
    if (openStack.at(-1) !== this) return;
    event.preventDefault();
    this.requestClose();
  }

  /** يبقي Tab داخل النافذة */
  protected trapFocus(event: Event) {
    const items = [...this.panel().nativeElement.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (el) => el.offsetParent !== null,
    );
    if (!items.length) return;
    const first = items[0],
      last = items[items.length - 1];
    const backwards = (event as KeyboardEvent).shiftKey;
    if (backwards && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!backwards && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}
