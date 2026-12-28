import {
  Component,
  DestroyRef,
  ElementRef,
  Injectable,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from './icon';
import { StepIcon, StepIconName } from './step-icon';

/** done منجزة، wait جارية أو بانتظار، bad مرفوضة أو مفسوخة، off ملغاة، missing لم يحن وقتها */
export type StepTone = 'done' | 'wait' | 'bad' | 'off' | 'missing';

export interface StepNode {
  key: string;
  label: string;
  icon: StepIconName;
  tone: StepTone;
  /** رقم مستند الخطوة، يظهر قبل حالتها */
  number?: string | null;
  /** السطر تحت العنوان: الحالة أو التاريخ؛ فارغ = العنوان وحده */
  state: string;
  link: string | null;
  query?: Record<string, string>;
}

/** العجلة: تكبير الخطوة في الوسط، وعمق القوس (بُعد الخطوة عن القارئ بحسب بعدها عن الوسط)، ومنظوره (perspective في الأنماط) */
const GROW = 0.2,
  DEPTH = 45,
  PERSPECTIVE = 1200;
/** بُعد دائرة الخطوة الطرفية عن حافة اللوحة: يتسع لعنوانها، والباقي للخط الممتد إلى الحافة */
const EDGE = 72;
/** نابض الدوران: صلابة وتخميد يعطيان تباطؤاً ثم ارتداداً خفيفاً قبل الاستقرار */
const STIFFNESS = 60,
  DAMPING = 11;
const smooth = (f: number) => f * f * (3 - 2 * f);

/** الخطوة التي كانت في وسط عجلة مجموعة ما (دراسة، مشروع) عند مغادرة صفحتها: تبدأ منها عجلة الصفحة التالية */
@Injectable({ providedIn: 'root' })
class StepChainMemory {
  private spot: { group: string; key: string } | null = null;

  leave(group: string, key: string) {
    this.spot = { group, key };
  }
  spotOf(group: string) {
    return this.spot?.group === group ? this.spot.key : null;
  }
}

/**
 * سلسلة خطوات متتابعة على شكل عجلة أفقية (قرار المستخدم 2026-12-06، النموذج في docs/prototypes/study-chain-wheel.html).
 * الخطوات وحالاتها ممن يستعملها: سلسلة الدراسة (app-study-chain)، وسير مشروع الإشراف وعقوده (app-project-chain).
 * - خمس خطوات ظاهرة (ثلاث في الشاشة الضيقة) موزّعة على العرض كله: الطرفيتان قرب حافتي اللوحة، وخطوة الصفحة المفتوحة في
 *   الوسط مكبّرة (صفحة ليست خطوة: الجارية). بلا مؤشّر ولا شريط تمرير.
 * - الخط يمتد من الطرفيتين إلى حافتي اللوحة ويتلاشى فيهما متى كانت بعدهما خطوات، فلا فراغ على الأطراف؛ وما بعد الخمس
 *   مخفيّ يدخل من طرف العجلة ويخرج أثناء الدوران.
 * - عند الفتح تدور العجلة من أول السلسلة وتتباطأ وترتدّ قليلاً حتى تستقر، وعند الاستقرار تقفز الدائرة وتتحرك أيقونة الخطوة.
 * - الضغط على خطوة لها صفحة (دائرتها أو عنوانها أو رقمها) ينقل إليها. خطوة لم يحن وقتها تدور إلى الوسط للاطلاع،
 *   والأسهم وHome/End من لوحة المفاتيح تديرها؛ والعودة بالنقر على خطوة الصفحة نفسها (لا زر للعودة).
 * - الانتقال بين صفحات المجموعة نفسها (group): تبدأ العجلة من الخطوة التي غادرها المستخدم، لا من أول السلسلة.
 * - الخطوة الجارية (آخر خطوة بدأت) تنبض دائرتها أينما كانت.
 * - لكل خطوة أيقونتها، وحالتها من لون الدائرة وعلامة في زاويتها: منجزة ممتلئة بـ ✓، جارية بإطار، مرفوضة بـ ✕،
 *   ملغاة بقفل، ولم يحن وقتها متقطعة. الصفحة الحالية بهالة.
 * - تحت الدائرة سطران فقط (أقل ارتفاع): العنوان، ثم الرقم والحالة في سطر واحد.
 * من فعّل «تقليل الحركة» في نظامه تظهر له العجلة مستقرة بلا دوران ولا قفز ولا نبض.
 */
@Component({
  selector: 'app-step-chain',
  imports: [RouterLink, Icon, StepIcon],
  template: `
      <div #stage class="stage" tabindex="0" (keydown)="onKey($event)"
           [attr.aria-label]="label() + ': اضغط خطوة لفتح صفحتها، أو استخدم الأسهم لتدويرها إلى الوسط'">
        @for (n of segments(); track n) {
          <span #seg class="seg" [class.filled]="filled(n)" [class.dashed]="!linked(n)" aria-hidden="true"></span>
        }
        <ol class="chain" [attr.aria-label]="label()">
          @for (step of steps(); track step.key; let i = $index) {
            <li #item [class]="'step ' + step.tone" [class.current]="step.key === current()" [class.center]="i === centered()"
                [class.running]="i === running() && step.tone === 'wait'" [class.opens]="opens(step)"
                [attr.aria-current]="step.key === current() ? 'step' : null" (click)="pick(i, $event)" (mouseenter)="playIcon(i)">
              <span class="dot">
                <app-step-icon [name]="step.icon" />
                <!-- الدائرة رابط صفحة الخطوة متى صدرت (إلا الصفحة نفسها) -->
                @if (opens(step)) {
                  <a class="hit" [routerLink]="step.link" [queryParams]="step.query ?? null" [attr.aria-label]="'فتح ' + step.label" [title]="'فتح ' + step.label"></a>
                }
                @switch (step.tone) {
                  @case ('done') { <span class="mark"><app-icon name="checkmark" [size]="8" [weight]="3.6" /></span> }
                  @case ('bad') { <span class="mark"><app-icon name="xmark" [size]="8" [weight]="3.6" /></span> }
                  @case ('off') { <span class="mark"><app-icon name="lock" [size]="8" /></span> }
                }
              </span>
              <span class="label">{{ step.label }}</span>
              <span class="meta">
                @if (step.number) {
                  @if (step.link && !here(step)) { <a class="number mono" [routerLink]="step.link">{{ step.number }}</a> }
                  @else { <span class="number mono">{{ step.number }}</span> }
                }
                @if (step.state) {
                  @if (!step.number && opens(step)) { <a class="state go" [routerLink]="step.link" [queryParams]="step.query ?? null">{{ step.state }}</a> }
                  @else { <small class="state">{{ step.state }}</small> }
                }
              </span>
            </li>
          }
        </ol>
      </div>
  `,
  styleUrl: './step-chain.scss',
})
export class StepChain {
  steps = input.required<readonly StepNode[]>();
  /** اسم السلسلة لقارئ الشاشة */
  label = input.required<string>();
  /** صفحات المجموعة الواحدة (دراسة، مشروع) تتابع عجلتها من صفحة إلى التي بعدها */
  group = input.required<string>();
  /** خطوة الصفحة المعروضة؛ null = صفحة ليست خطوة، فتقف العجلة على الجارية */
  current = input<string | null>(null);

  private destroyRef = inject(DestroyRef);
  private memory = inject(StepChainMemory);
  private router = inject(Router);
  private stage = viewChild<ElementRef<HTMLElement>>('stage');
  private items = viewChildren<ElementRef<HTMLElement>>('item');
  private segs = viewChildren<ElementRef<HTMLElement>>('seg');
  private icons = viewChildren(StepIcon);

  /** الخطوة الجارية: آخر خطوة بدأت (غير متقطعة) — تنبض دائرتها */
  running = computed(() => {
    const all = this.steps();
    for (let i = all.length - 1; i > 0; i--) if (all[i].tone !== 'missing') return i;
    return 0;
  });
  /** خطوة الصفحة المفتوحة — العجلة تتوسطها؛ صفحة ليست في السلسلة: الجارية */
  home = computed(() => {
    const at = this.steps().findIndex((s) => s.key === this.current());
    return at >= 0 ? at : this.running();
  });
  /** الخطوة التي في الوسط الآن (تتبدّل أثناء الدوران)، والتي تتجه إليها العجلة */
  centered = signal(0);
  aimed = signal(0);
  /** فهارس الوصلات: وصلة بين كل خطوتين متتاليتين */
  segments = computed(() =>
    this.steps()
      .slice(1)
      .map((_, i) => i),
  );

  // حالة الدوران (خارج الإشارات: تتغير كل إطار)
  private pos = 0;
  private vel = 0;
  private target = 0;
  private side = 2;
  private slot = 0;
  private frame = 0;
  private last = 0;
  private landed = true;
  private started = false;
  private lastHome = -1;
  private timers: ReturnType<typeof setTimeout>[] = [];
  private reduce =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    // بعد كل رسم يتغير فيه عدد الخطوات أو خطوة الصفحة: أول مرة تدور العجلة من البداية، وبعدها تتجه إلى خطوة الصفحة الجديدة
    afterRenderEffect(() => {
      const home = this.home();
      this.items();
      this.segs();
      untracked(() => {
        this.layout();
        if (!this.started) {
          this.started = true;
          this.enter(home);
        } else if (home !== this.lastHome) this.go(home);
        this.lastHome = home;
        this.render();
      });
    });
    afterNextRender(() => {
      const stage = this.stage()?.nativeElement;
      if (!stage || typeof ResizeObserver !== 'function') return;
      const observer = new ResizeObserver(() => {
        this.layout();
        this.render();
      });
      observer.observe(stage);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    this.destroyRef.onDestroy(() => {
      // الخطوة التي تتجه إليها العجلة (هي التي في الوسط متى استقرت)
      const at = this.started && this.steps()[this.aimed()];
      if (at) this.memory.leave(this.group(), at.key);
      if (this.frame) cancelAnimationFrame(this.frame);
      this.timers.forEach(clearTimeout);
    });
  }

  /** دائرة الخطوة (وحالتها إن لم يكن لها رقم) رابط صفحتها متى بلغها العمل، إلا إن كانت الصفحة المفتوحة نفسها */
  opens(step: StepNode) {
    return !!step.link && !this.here(step) && step.tone !== 'missing';
  }
  /** رابط الخطوة هو الصفحة المفتوحة (ضبط الجودة في صفحة المشروع: مراحله فيها) */
  here(step: StepNode) {
    const at = this.steps().find((s) => s.key === this.current());
    return (
      step.key === this.current() ||
      (!!at && at.link === step.link && at.query?.['tab'] === step.query?.['tab'])
    );
  }
  /** الخط بعد الخطوة i صلب إن وُجدت التالية */
  linked(i: number) {
    const next = this.steps()[i + 1];
    return !!next && next.tone !== 'missing';
  }
  /** وممتلئ بلون العلامة إن اكتملت الخطوة i */
  filled(i: number) {
    return this.linked(i) && this.steps()[i].tone === 'done';
  }

  // ───────────── العجلة ─────────────

  /** أدر العجلة حتى تصير الخطوة i في الوسط */
  go(i: number) {
    this.target = Math.max(0, Math.min(this.steps().length - 1, i));
    this.aimed.set(this.target);
    this.landed = false;
    this.animate();
  }

  /**
   * الضغط على خطوة لها صفحة ينقل إليها كالضغط على رقمها (2026-12-06)؛ وخطوة الصفحة نفسها أو خطوة لم تصدر تدور إلى الوسط.
   * الروابط داخل الخطوة (الدائرة والرقم والحالة) يتولاها الموجّه نفسه.
   */
  pick(i: number, event: MouseEvent) {
    if ((event.target as Element | null)?.closest('a')) return;
    const step = this.steps()[i];
    if (step && this.opens(step)) {
      const url = this.router.createUrlTree([step.link], { queryParams: step.query ?? {} });
      if (event.ctrlKey || event.metaKey || event.shiftKey)
        window.open(this.router.serializeUrl(url), '_blank');
      else void this.router.navigateByUrl(url);
      return;
    }
    this.go(i);
  }

  /** الأسهم في اتجاه القراءة (اليسار = الخطوة التالية)، وHome/End لأول السلسلة وآخرها */
  onKey(event: KeyboardEvent) {
    const step = ({ ArrowLeft: 1, ArrowRight: -1 } as Record<string, number>)[event.key];
    if (step) {
      event.preventDefault();
      this.go(this.target + step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.go(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      this.go(this.steps().length - 1);
    }
  }

  playIcon(i: number) {
    if (!this.reduce) this.icons()[i]?.play();
  }

  /** خمس خطوات (ثلاث تحت 640px) بمسافات متساوية، الطرفيتان على بعد EDGE من الحافتين؛ وعرض كل خطوة = المسافة بين خطوتين */
  private layout() {
    const width = this.stage()?.nativeElement.clientWidth ?? 0;
    this.side = width && width < 640 ? 1 : 2;
    this.slot = Math.max(0, width / 2 - Math.min(EDGE, width / (4 * this.side + 2))) / this.side;
    for (const ref of this.items()) {
      ref.nativeElement.style.width = `${this.slot}px`;
      ref.nativeElement.style.marginLeft = `${-this.slot / 2}px`;
    }
  }

  /**
   * أول رسم: القادم من خطوة أخرى في المجموعة نفسها تبدأ عجلته من تلك الخطوة وتدور إلى خطوة الصفحة؛
   * والقادم من خارجها تدور عجلته من أولها
   */
  private enter(home: number) {
    const from = this.steps().findIndex((s) => s.key === this.memory.spotOf(this.group()));
    if (from < 0) {
      this.spin(home);
      return;
    }
    this.pos = this.target = from;
    this.vel = 0;
    this.aimed.set(from);
    this.centered.set(from);
    if (from === home) {
      this.land(home);
      return;
    }
    this.go(home);
  }

  /** الدوران عند الفتح: من أول السلسلة إلى خطوة الصفحة (أو هزّة قصيرة إن كانت في البداية)؛ بلا حركة: تقف عليها مباشرة */
  private spin(run: number) {
    if (this.reduce || typeof requestAnimationFrame !== 'function') {
      this.pos = this.target = run;
      this.vel = 0;
      this.landed = true;
      this.aimed.set(run);
      this.centered.set(run);
      return;
    }
    this.pos = this.target = run >= 2 ? 0 : run + 1.4;
    this.vel = 0;
    this.aimed.set(run);
    this.timers.push(setTimeout(() => this.go(run), 260));
  }

  private animate() {
    if (this.reduce || typeof requestAnimationFrame !== 'function') {
      this.pos = this.target;
      this.vel = 0;
      this.render();
      return;
    }
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((t) => this.tickFrame(t));
  }

  /** إطار حركة: نابض مخمّد بالزمن الفعلي مقسّماً إلى خطوات ≤ 8ms (المدة نفسها على الأجهزة البطيئة)، ويتوقف حين تستقر */
  private tickFrame(now: number) {
    let elapsed = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    while (elapsed > 0) {
      const dt = Math.min(0.008, elapsed);
      elapsed -= dt;
      this.vel += (STIFFNESS * (this.target - this.pos) - DAMPING * this.vel) * dt;
      this.pos += this.vel * dt;
    }
    // الارتداد الأخير قارب الانتهاء: تبدأ قفزة الاستقرار قبل التوقف التام فتبدو جزءاً من الحركة نفسها
    if (!this.landed && Math.abs(this.target - this.pos) < 0.04 && Math.abs(this.vel) < 0.3) {
      this.landed = true;
      this.land(Math.round(this.target));
    }
    const settled = Math.abs(this.target - this.pos) < 0.0005 && Math.abs(this.vel) < 0.0005;
    if (settled) {
      this.pos = this.target;
      this.vel = 0;
    }
    this.render();
    this.frame = settled ? 0 : requestAnimationFrame((t) => this.tickFrame(t));
  }

  /** قفزة الاستقرار على الخطوة التي وقفت عليها العجلة، ثم حركة أيقونتها */
  private land(i: number) {
    const dot = this.items()[i]?.nativeElement.querySelector<HTMLElement>('.dot');
    if (!dot) return;
    this.items().forEach((ref) =>
      ref.nativeElement.querySelector('.dot')?.classList.remove('land'),
    );
    void dot.getBoundingClientRect();
    dot.classList.add('land');
    this.timers.push(setTimeout(() => this.playIcon(i), 120));
  }

  /** شفافية الخطوة بحسب بعدها عن الوسط: الخمس ظاهرة، وما بعدها يتلاشى سريعاً وهو يدخل أو يخرج من طرف العجلة */
  private fade(d: number) {
    const a = Math.abs(d),
      side = this.side;
    return a <= side ? 1 - a * 0.16 : Math.max(0, (1 - side * 0.16) * (1 - (a - side) / 0.6));
  }

  /**
   * يضع كل خطوة ووصلة في مكانها من العجلة: في العمق على قوس والوسطى مكبّرة، وأفقياً بمسافات متساوية على الشاشة
   * (الموضع الأفقي مضروب في عكس تصغير المنظور، فالبعيدة تصغر ولا تقترب من الوسط فتبقى الطرفيتان عند الحافتين)
   */
  private render() {
    const slot = this.slot;
    const z = (d: number) => -DEPTH * d * d,
      x = (d: number) => (-d * slot * (PERSPECTIVE - z(d))) / PERSPECTIVE;
    this.items().forEach((ref, i) => {
      const el = ref.nativeElement,
        d = i - this.pos,
        opacity = this.fade(d);
      const scale = 1 + GROW * smooth(Math.max(0, 1 - Math.abs(d)));
      el.style.transform = `translate3d(${x(d)}px, 0, ${z(d)}px) scale(${scale})`;
      el.style.opacity = String(opacity);
      el.style.visibility = opacity > 0.01 ? '' : 'hidden';
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
    });
    // الوصلة من الخطوة i إلى i+1: طولها وميلها من موقعي الدائرتين على القوس، وتظهر بشفافية أقرب طرفيها إلى الوسط
    // (فوصلة الطرفية إلى خطوة مخفية تمتد إلى الحافة وتذوب فيها)
    this.segs().forEach((ref, i) => {
      const el = ref.nativeElement,
        d = i - this.pos;
      const dx = x(d) - x(d + 1),
        dz = z(d + 1) - z(d),
        length = Math.hypot(dx, dz);
      el.style.width = `${length}px`;
      el.style.left = `calc(50% - ${length}px)`;
      el.style.transform = `translate3d(${x(d)}px, 0, ${z(d)}px) rotateY(${Math.atan2(dz, dx)}rad)`;
      el.style.opacity = String(Math.max(this.fade(d), this.fade(d + 1)));
    });
    this.centered.set(Math.round(this.pos));
  }
}
