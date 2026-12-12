import {
  Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, computed, effect, inject, input, signal, untracked, viewChild, viewChildren
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '@shared/ui/icon';
import {
  DIWAN_STAGES, DOCUMENT_STATUSES, StudyChain, StudyDiwanStage, StudyDocumentKind, StudyProjectStatus, StudyQualityPhase
} from '../data-access/studies.models';
import { StudyChainMemory } from '../data-access/study-chain-memory';
import { StudyStepIcon, StudyStepIconName } from './study-step-icon';

/**
 * صفحة تُعرض فيها السلسلة: مستند، أو المشروع (وتبويب مخطط التنفيذ فيه = schedule)، أو معاملة الديوان،
 * أو صفحتا الطباعة والأرشفة وتسليم المشروع
 */
export type StudyChainPage = StudyDocumentKind | 'project' | 'schedule' | 'diwan' | 'archive' | 'handover';

interface ChainStep {
  key: StudyChainPage | 'quality' | 'schedule';
  label: string;
  number: string | null;
  status: number | null;
  statusName: string;
  link: string | null;
  /** معاملات الرابط: تبويب مخطط التنفيذ في صفحة المشروع */
  query?: Record<string, string>;
  /** خطوة من خطوات المشروع بعده (الجودة، المخطط، الطباعة، التسليم): لا نص تحتها ما لم يبلغها المشروع */
  projectStep?: true;
}

type StepTone = 'done' | 'wait' | 'bad' | 'off' | 'missing';

/** أيقونة كل خطوة (StudyStepIcon) */
const STEP_ICONS: Record<ChainStep['key'], StudyStepIconName> = {
  requests: 'request', assignments: 'assignment', responses: 'response', diwan: 'diwan', startOrders: 'start',
  project: 'project', quality: 'quality', schedule: 'schedule', archive: 'archive', handover: 'handover'
};

/** العجلة: تكبير الخطوة في الوسط، وعمق القوس (بُعد الخطوة عن القارئ بحسب بعدها عن الوسط)، ومنظوره (perspective في الأنماط) */
const GROW = 0.2, DEPTH = 45, PERSPECTIVE = 1200;
/** بُعد دائرة الخطوة الطرفية عن حافة اللوحة: يتسع لعنوانها، والباقي للخط الممتد إلى الحافة */
const EDGE = 72;
/** نابض الدوران: صلابة وتخميد يعطيان تباطؤاً ثم ارتداداً خفيفاً قبل الاستقرار */
const STIFFNESS = 60, DAMPING = 11;
const smooth = (f: number) => f * f * (3 - 2 * f);

const PROJECT_STATUS_NAMES: Record<number, string> = { 1: 'جارٍ', 2: 'معلّق', 3: 'مكتمل', 4: 'ملغى' };
/** حالة المشروع بألوان حالات المستند: جارٍ/معلّق = بانتظار، مكتمل = معتمد، ملغى = ملغى */
const PROJECT_TONE: Record<number, number> = { 1: 2, 2: 2, 3: 3, 4: 5 };
/** شكل خطوة الديوان من مرحلتها: موافقة منجزة، رفض مرفوضة، ملغاة، وما سواها جارية */
const DIWAN_TONE: Partial<Record<StudyDiwanStage, number>> = { 4: 3, 5: 4, 9: 5 };
const docStatusName = (s: number | null) => DOCUMENT_STATUSES.find(x => x.value === s)?.label ?? '';

/**
 * عقدة ضبط الجودة بعد المشروع (من السلسلة: projectQualityPhase): خطوة واحدة يقسّمها قسم الجودة إلى مراحل ومهام
 * (الإنجاز تُظهره حالة عقدة المشروع). لم تبدأ = متقطعة، عند الجودة = جارية (واعتمدته وينتظر توقيع رئيس الفرع = جارية
 * «بانتظار رئيس الفرع»)، معتمدة = منجزة، وأُعيد إلى الأقسام = مرفوضة
 * حتى يُحال من جديد.
 */
function qualityStep(projectId: number, phase: StudyQualityPhase, returned: boolean, awaitingBranchHead = false): ChainStep {
  const [status, statusName]: [number | null, string] = phase >= StudyQualityPhase.QualityApproved ? [3, 'اعتمده ضبط الجودة']
    : phase === StudyQualityPhase.QualityControl ? (awaitingBranchHead ? [2, 'بانتظار رئيس الفرع'] : [2, 'عند ضبط الجودة'])
    : returned ? [4, 'أُعيد إلى الأقسام'] : [null, ''];
  // مراحل الجودة ومهامها في «المراحل والمهام» بصفحة المشروع
  return { key: 'quality', label: 'ضبط الجودة', number: null, status, statusName, link: `/studies/projects/${projectId}`, projectStep: true };
}

/**
 * عقدة مخطط التنفيذ الزمني بعد ضبط الجودة (خطوة إلزامية للتخطيط وإدارة المشاريع)، واعتماده بالتواقيع إجراء داخلها لا عقدة
 * منفصلة (قرار المستخدم 2026-12-10): لم يحن وقتها = متقطعة، اعتمدت الجودة (الخطوة 3) = جارية «بانتظار الرفع»، أُكّد الرفع
 * (الخطوة 4) بلا اكتمال التواقيع = جارية «قيد التوقيع»، اكتملت (projectScheduleApproved) أو الخطوة 5 = منجزة «اعتُمد المخطط».
 * رفض أحد الموقّعين يعيد المشروع إلى الخطوة 3، والإعادة من الجودة أو رفض تسليم قديم يعيدانها متقطعة.
 */
function scheduleStep(projectId: number, phase: StudyQualityPhase, approved: boolean): ChainStep {
  const [status, statusName]: [number | null, string] = phase === StudyQualityPhase.Archived
    || (phase === StudyQualityPhase.ScheduleUploaded && approved) ? [3, 'اعتُمد المخطط']
    : phase === StudyQualityPhase.ScheduleUploaded ? [2, 'قيد التوقيع']
    : phase === StudyQualityPhase.QualityApproved ? [2, 'بانتظار الرفع'] : [null, ''];
  return {
    key: 'schedule', label: 'مخطط التنفيذ الزمني', number: null, status, statusName,
    link: `/studies/projects/${projectId}`, query: { tab: 'schedule' }, projectStep: true
  };
}

/**
 * عقدة الطباعة والأرشفة (2026-12-05): مكتب الطباعة يطبع المخططات بعد اكتمال تواقيع مخطط التنفيذ ثم يؤكد. الخطوة 4 بعد
 * الاكتمال = جارية «بانتظار الطباعة»، 5 = منجزة، وقبلهما متقطعة. لها صفحة (روابطها من الخطوة 4).
 */
function archiveStep(projectId: number, phase: StudyQualityPhase, scheduleApproved: boolean): ChainStep {
  const [status, statusName]: [number | null, string] = phase === StudyQualityPhase.Archived ? [3, 'طُبعت وأُرشفت']
    : phase === StudyQualityPhase.ScheduleUploaded && scheduleApproved ? [2, 'بانتظار الطباعة'] : [null, ''];
  return { key: 'archive', label: 'الطباعة والأرشفة', number: null, status, statusName, link: `/studies/projects/${projectId}/archive`, projectStep: true };
}

/**
 * عقدة «تأكيد التسليم» (2026-12-10: تأكيد واحد من الديوان أو التنسيق والارتباط بدل التواقيع، بلا رفض). الخطوة 5 والمشروع
 * مكتمل = منجزة «سُلِّم»، الخطوة 5 والمشروع جارٍ = جارية «بانتظار التأكيد»، ملغى = مقفلة، وقبلها متقطعة.
 */
function handoverStep(projectId: number, phase: StudyQualityPhase, projectStatus: StudyProjectStatus | null): ChainStep {
  const archived = phase === StudyQualityPhase.Archived;
  const [status, statusName]: [number | null, string] = !archived ? [null, '']
    : projectStatus === StudyProjectStatus.Completed ? [3, 'سُلِّم']
    : projectStatus === StudyProjectStatus.Cancelled ? [5, 'أُلغي المشروع'] : [2, 'بانتظار التأكيد'];
  return { key: 'handover', label: 'تأكيد التسليم', number: null, status, statusName, link: `/studies/projects/${projectId}/handover`, projectStep: true };
}

/**
 * سلسلة الدراسة من الطلب إلى المشروع ثم خطواته الإلزامية (ضبط الجودة، مخطط التنفيذ الزمني، الطباعة والأرشفة، تسليم المشروع)
 * على شكل عجلة أفقية (قرار المستخدم 2026-12-06، النموذج في docs/prototypes/study-chain-wheel.html):
 * - خمس خطوات ظاهرة (ثلاث في الشاشة الضيقة) موزّعة على العرض كله: الطرفيتان قرب حافتي اللوحة، وخطوة الصفحة المفتوحة في
 *   الوسط مكبّرة (2026-12-06: الوسط هو الخطوة التي انتقل إليها المستخدم؛ صفحة بلا خطوة: الجارية). بلا مؤشّر ولا شريط تمرير.
 * - الخط يمتد من الطرفيتين إلى حافتي اللوحة ويتلاشى فيهما متى كانت بعدهما خطوات، فلا فراغ على الأطراف؛ وما بعد الخمس
 *   مخفيّ يدخل من طرف العجلة ويخرج أثناء الدوران.
 * - عند الفتح تدور العجلة من أول الدراسة وتتباطأ وترتدّ قليلاً حتى تستقر خطوة الصفحة، وعند الاستقرار تقفز الدائرة وتتحرك
 *   أيقونة الخطوة (StudyStepIcon).
 * - الضغط على خطوة لها صفحة (دائرتها أو عنوانها أو رقمها) ينقل إليها فتدور العجلة إليها في صفحتها (2026-12-06: الضغط على
 *   الخطوة كالضغط على رقمها). خطوة لم تصدر تدور إلى الوسط للاطلاع، والأسهم وHome/End من لوحة المفاتيح تديرها؛
 *   والعودة بالنقر على خطوة الصفحة نفسها (لا زر للعودة: قرار المستخدم 2026-12-06).
 *   ضبط الجودة ينقل إلى صفحة المشروع، ومخطط التنفيذ الزمني إلى تبويبه فيها (2026-12-06).
 * - الانتقال بين خطوات الدراسة نفسها (2026-12-06): الصفحة التالية تعرض السلسلة فوراً من StudyChainMemory أثناء تحميلها،
 *   وتبدأ عجلتها من الخطوة التي غادرها المستخدم وتدور إلى خطوة صفحتها؛ الدوران من أول الدراسة للقادم من خارجها فقط.
 * - الخطوة الجارية (آخر خطوة بدأت) تنبض دائرتها أينما كانت.
 * - لكل خطوة أيقونتها، وحالتها من لون الدائرة وعلامة في زاويتها: منجزة ممتلئة بـ ✓، جارية بإطار (والجارية الحالية تنبض)،
 *   مرفوضة بـ ✕، ملغاة بقفل، ولم تصدر متقطعة. الصفحة الحالية بهالة.
 * - تحت الدائرة سطران فقط (أقل ارتفاع): العنوان، ثم الرقم والحالة في سطر واحد. الرقم وحالة خطوة بلا رقم لها صفحة روابط أيضاً.
 *   الخطوة التي لم تصدر لا تُنشأ من هنا (زر «إنشاء التالي» في صفحة المستند السابق).
 * من فعّل «تقليل الحركة» في نظامه تظهر له العجلة مستقرة على خطوة الصفحة بلا دوران ولا قفز ولا نبض.
 */
@Component({
  selector: 'app-study-chain',
  imports: [RouterLink, Icon, StudyStepIcon],
  template: `
      <div #stage class="stage" tabindex="0" (keydown)="onKey($event)"
           aria-label="خطوات الدراسة: اضغط خطوة لفتح صفحتها، أو استخدم الأسهم لتدويرها إلى الوسط">
        @for (n of segments(); track n) {
          <span #seg class="seg" [class.filled]="filled(n)" [class.dashed]="!linked(n)" aria-hidden="true"></span>
        }
        <ol class="chain" aria-label="سلسلة الدراسة">
          @for (step of steps(); track step.key; let i = $index) {
            <li #item [class]="'step ' + tone(step)" [class.current]="step.key === current()" [class.center]="i === centered()"
                [class.running]="i === running() && tone(step) === 'wait'" [class.opens]="opens(step)"
                [attr.aria-current]="step.key === current() ? 'step' : null" (click)="pick(i, $event)" (mouseenter)="playIcon(i)">
              <span class="dot">
                <app-study-step-icon [name]="iconOf(step)" />
                <!-- الدائرة رابط صفحة الخطوة متى صدرت (إلا الصفحة نفسها) -->
                @if (opens(step)) {
                  <a class="hit" [routerLink]="step.link" [queryParams]="step.query ?? null" [attr.aria-label]="'فتح ' + step.label" [title]="'فتح ' + step.label"></a>
                }
                @switch (tone(step)) {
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
                  @if (step.statusName) { <small class="state">{{ step.statusName }}</small> }
                } @else if (step.statusName) {
                  @if (opens(step)) { <a class="state go" [routerLink]="step.link" [queryParams]="step.query ?? null">{{ step.statusName }}</a> }
                  @else { <small class="state">{{ step.statusName }}</small> }
                } @else if (!step.projectStep) {
                  <small class="state">لم يصدر بعد</small>
                }
              </span>
            </li>
          }
        </ol>
      </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    /* أقل ارتفاع يتسع للخطوة المكبّرة: الدائرة في الأعلى وتحتها سطران متلاصقان. الحافتان تتلاشيان فيذوب فيهما الخط الممتد.
       فوق الدائرة فسحة لحلقة الاستقرار ونبض الجارية (overflow يقصّهما)، تأخذ هامش اللوحة العلوي بالهامش السالب */
    .stage { position: relative; height: 80px; margin-top: -6px; overflow: hidden; perspective: 1200px; user-select: none; outline: none;
      mask-image: linear-gradient(to right, transparent, #000 28px, #000 calc(100% - 28px), transparent); } /* raw-color-ok: قناع شفافية لا لون ظاهر */
    .stage:focus-visible { box-shadow: inset 0 0 0 2px var(--brand-200); border-radius: 12px; }
    /* الوصلات والقائمة يملآن العجلة؛ لكلٍّ منظوره من مركزها فتبقى الوصلات على أطراف الدوائر */
    .chain { position: absolute; inset: 0; margin: 0; padding: 0; list-style: none; perspective: 1200px; }

    /* الخطوة تكبر حول مركز دائرتها فيبقى الخط متصلاً، ونصوصها تكبر إلى الأسفل */
    .step { position: absolute; top: 15px; left: 50%; display: grid; justify-items: center; align-content: start; text-align: center;
      padding: 0 6px; transform-origin: 50% 13px; cursor: pointer; }
    .seg { position: absolute; top: 26.5px; height: 3px; border-radius: 2px; transform-origin: right center; background: var(--ink-300); }
    .seg.filled { background: var(--brand-600); }
    .seg.dashed { background: none; height: 0; border-top: 2px dashed var(--ink-300); }

    .dot { position: relative; width: 26px; height: 26px; display: grid; place-items: center; border-radius: 50%;
      background: var(--surface); color: var(--ink-400); border: 2px dashed var(--ink-300); }
    .done .dot { background: var(--brand-600); color: var(--on-brand); border: 0; }
    .wait .dot { color: var(--brand-600); border: 2px solid var(--brand-600); }
    .bad .dot { background: var(--danger-500); color: var(--on-danger); border: 0; }
    .off .dot { color: var(--ink-500); border: 2px solid var(--ink-300); }
    .current .dot { outline: 3px solid var(--brand-200); }
    /* الدائرة رابط: مساحة الضغط تغطيها كلها، وحلقة عند المرور */
    .hit { position: absolute; inset: -3px; border-radius: 50%; z-index: 1; }
    .hit:focus-visible { outline: 2px solid var(--brand-500); outline-offset: 1px; }
    .opens .dot { transition: box-shadow .15s; }
    .opens:hover .dot { box-shadow: 0 0 0 4px var(--brand-100); }
    /* علامة الحالة: دائرة ممتلئة منتظمة مزاحة قليلاً إلى يمين الدائرة وأسفلها، بحلقة بلون اللوحة تفصلها عنها.
       الاسم mark لا badge: .badge العام (الشارات) يضيف حشوة تشوّه الدائرة */
    .mark { position: absolute; right: -5px; bottom: -4px; box-sizing: border-box; width: 14px; height: 14px; padding: 0;
      border-radius: 50%; display: grid; place-items: center; line-height: 0;
      background: var(--brand-600); color: var(--on-brand); box-shadow: 0 0 0 2px var(--surface); }
    .bad .mark { background: var(--danger-600); color: var(--on-danger); }
    .off .mark { background: var(--ink-500); color: var(--surface); }
    /* نبض الخطوة الجارية في طبقة مستقلة كي لا يتعارض مع قفزة الاستقرار */
    .running .dot::after { content: ''; position: absolute; inset: -2px; border-radius: 50%; animation: pulse 1.9s ease-out infinite; }
    @keyframes pulse { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--brand-500) 45%, transparent); } 100% { box-shadow: 0 0 0 9px transparent; } }
    /* عند الاستقرار: قفزة نابضة قصيرة وحلقة تتسع وتتلاشى */
    .dot.land { animation: land .75s cubic-bezier(.34, 1.56, .64, 1); }
    .dot.land::before { content: ''; position: absolute; inset: -2px; border-radius: 50%; border: 2px solid var(--brand-500); animation: ripple .8s ease-out forwards; }
    @keyframes land { 0% { transform: scale(1); } 35% { transform: scale(1.22); } 65% { transform: scale(.95); } 100% { transform: scale(1); } }
    @keyframes ripple { from { transform: scale(1); opacity: .7; } to { transform: scale(1.5); opacity: 0; } }

    .label { font-size: 12px; line-height: 1.25; color: var(--ink-500); margin-top: 2px; max-width: 100%;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: color .15s; }
    .step:hover .label { color: var(--brand-700); }
    .center .label, .current .label { color: var(--ink-900); font-weight: 700; }
    /* الرقم والحالة في سطر واحد */
    .meta { display: flex; justify-content: center; align-items: baseline; gap: 5px; max-width: 100%; min-width: 0; }
    .number { min-width: 0; font-size: 11px; line-height: 1.3; font-weight: 700; color: var(--ink-900); text-decoration: none; max-width: 100%;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; direction: ltr; unicode-bidi: isolate; }
    a.number { color: var(--brand-700); }
    a.number:hover, a.number:focus-visible { text-decoration: underline; }
    .state { font-size: 11px; line-height: 1.3; color: var(--ink-500); white-space: nowrap; }
    .done .state { color: var(--brand-700); }
    .wait .state { color: var(--warning-700); }
    .bad .state { color: var(--danger-700); }
    a.state { font-weight: 700; text-decoration: none; }
    a.state:hover, a.state:focus-visible { text-decoration: underline; }

    @media (prefers-reduced-motion: reduce) {
      .running .dot::after, .dot.land, .dot.land::before { animation: none; }
      .opens .dot { transition: none; }
    }
  `]
})
export class StudyChainView {
  chain = input.required<StudyChain>();
  /** الصفحة المعروضة */
  current = input<StudyChainPage | null>(null);
  /** رقم الرد RSP (بيانات السلسلة من الخادم لا تحمله): تُمرّره الصفحة بعد جلبه، وإلا يظهر اسم الخطوة */
  responseNumber = input<string | null>(null);

  private destroyRef = inject(DestroyRef);
  private memory = inject(StudyChainMemory);
  private router = inject(Router);
  private stage = viewChild<ElementRef<HTMLElement>>('stage');
  private items = viewChildren<ElementRef<HTMLElement>>('item');
  private segs = viewChildren<ElementRef<HTMLElement>>('seg');
  private icons = viewChildren(StudyStepIcon);

  /** الخطوة الجارية: آخر خطوة بدأت (غير متقطعة) — تنبض دائرتها */
  running = computed(() => {
    const all = this.steps();
    for (let i = all.length - 1; i > 0; i--) if (this.tone(all[i]) !== 'missing') return i;
    return 0;
  });
  /** خطوة الصفحة المفتوحة — العجلة تتوسطها؛ صفحة ليست في السلسلة: الجارية */
  home = computed(() => {
    const at = this.steps().findIndex(s => s.key === this.current());
    return at >= 0 ? at : this.running();
  });
  /** الخطوة التي في الوسط الآن (تتبدّل أثناء الدوران)، والتي تتجه إليها العجلة */
  centered = signal(0);
  aimed = signal(0);
  /** فهارس الوصلات: وصلة بين كل خطوتين متتاليتين */
  segments = computed(() => this.steps().slice(1).map((_, i) => i));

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
  private reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    // بعد كل رسم يتغير فيه عدد الخطوات أو خطوة الصفحة: أول مرة تدور العجلة من البداية، وبعدها تتجه إلى خطوة الصفحة الجديدة
    afterRenderEffect(() => {
      const home = this.home();
      this.items(); this.segs();
      untracked(() => {
        this.layout();
        if (!this.started) { this.started = true; this.enter(home); }
        else if (home !== this.lastHome) this.go(home);
        this.lastHome = home;
        this.render();
      });
    });
    afterNextRender(() => {
      const stage = this.stage()?.nativeElement;
      if (!stage || typeof ResizeObserver !== 'function') return;
      const observer = new ResizeObserver(() => { this.layout(); this.render(); });
      observer.observe(stage);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    // السلسلة ورقم الرد للصفحة التالية، والخطوة التي في الوسط عند المغادرة لتبدأ منها عجلتها
    effect(() => {
      const c = this.chain(), number = this.responseNumber();
      untracked(() => {
        this.memory.remember(c);
        if (c.responseId && number) this.memory.rememberResponseNumber(c.responseId, number);
      });
    });
    this.destroyRef.onDestroy(() => {
      // الخطوة التي تتجه إليها العجلة (هي التي في الوسط متى استقرت)
      const at = this.steps()[this.aimed()];
      if (this.started && at) this.memory.leave(this.chain().requestId, at.key);
      if (this.frame) cancelAnimationFrame(this.frame);
      this.timers.forEach(clearTimeout);
    });
  }

  /** حالة الخطوة لشكلها: done منجزة، wait جارية أو بانتظار، bad مرفوضة، off ملغاة، missing لم تصدر */
  tone(step: ChainStep): StepTone {
    if (!step.number && step.status === null) return 'missing';
    switch (step.status) { case 3: return 'done'; case 4: return 'bad'; case 5: return 'off'; default: return 'wait'; }
  }
  /** دائرة الخطوة (وحالتها إن لم يكن لها رقم) رابط صفحتها متى بلغتها الدراسة، إلا إن كانت الصفحة المفتوحة نفسها */
  opens(step: ChainStep) { return !!step.link && !this.here(step) && this.tone(step) !== 'missing'; }
  /** رابط الخطوة هو الصفحة المفتوحة (ضبط الجودة في صفحة المشروع: مراحله فيها) */
  here(step: ChainStep) {
    const at = this.steps().find(s => s.key === this.current());
    return step.key === this.current() || (!!at && at.link === step.link && at.query?.['tab'] === step.query?.['tab']);
  }
  /** الخط بعد الخطوة i صلب إن وُجدت التالية */
  linked(i: number) {
    const next = this.steps()[i + 1];
    return !!next && this.tone(next) !== 'missing';
  }
  /** وممتلئ بلون العلامة إن اكتملت الخطوة i */
  filled(i: number) { return this.linked(i) && this.tone(this.steps()[i]) === 'done'; }

  iconOf(step: ChainStep): StudyStepIconName { return STEP_ICONS[step.key]; }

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
      if (event.ctrlKey || event.metaKey || event.shiftKey) window.open(this.router.serializeUrl(url), '_blank');
      else void this.router.navigateByUrl(url);
      return;
    }
    this.go(i);
  }

  /** الأسهم في اتجاه القراءة (اليسار = الخطوة التالية)، وHome/End لأول السلسلة وآخرها */
  onKey(event: KeyboardEvent) {
    const step = ({ ArrowLeft: 1, ArrowRight: -1 } as Record<string, number>)[event.key];
    if (step) { event.preventDefault(); this.go(this.target + step); }
    else if (event.key === 'Home') { event.preventDefault(); this.go(0); }
    else if (event.key === 'End') { event.preventDefault(); this.go(this.steps().length - 1); }
  }

  playIcon(i: number) { if (!this.reduce) this.icons()[i]?.play(); }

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
   * أول رسم: القادم من خطوة أخرى في الدراسة نفسها تبدأ عجلته من تلك الخطوة وتدور إلى خطوة الصفحة؛
   * والقادم من خارجها تدور عجلته من أول الدراسة
   */
  private enter(home: number) {
    const from = this.steps().findIndex(s => s.key === this.memory.spotOf(this.chain().requestId));
    if (from < 0) { this.spin(home); return; }
    this.pos = this.target = from; this.vel = 0;
    this.aimed.set(from); this.centered.set(from);
    if (from === home) { this.land(home); return; }
    this.go(home);
  }

  /** الدوران عند الفتح: من أول الدراسة إلى خطوة الصفحة (أو هزّة قصيرة إن كانت في البداية)؛ بلا حركة: تقف عليها مباشرة */
  private spin(run: number) {
    if (this.reduce || typeof requestAnimationFrame !== 'function') {
      this.pos = this.target = run; this.vel = 0; this.landed = true;
      this.aimed.set(run); this.centered.set(run);
      return;
    }
    this.pos = this.target = run >= 2 ? 0 : run + 1.4;
    this.vel = 0;
    this.aimed.set(run);
    this.timers.push(setTimeout(() => this.go(run), 260));
  }

  private animate() {
    if (this.reduce || typeof requestAnimationFrame !== 'function') {
      this.pos = this.target; this.vel = 0; this.render();
      return;
    }
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(t => this.tickFrame(t));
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
    if (settled) { this.pos = this.target; this.vel = 0; }
    this.render();
    this.frame = settled ? 0 : requestAnimationFrame(t => this.tickFrame(t));
  }

  /** قفزة الاستقرار على الخطوة التي وقفت عليها العجلة، ثم حركة أيقونتها */
  private land(i: number) {
    const dot = this.items()[i]?.nativeElement.querySelector<HTMLElement>('.dot');
    if (!dot) return;
    this.items().forEach(ref => ref.nativeElement.querySelector('.dot')?.classList.remove('land'));
    void dot.getBoundingClientRect();
    dot.classList.add('land');
    this.timers.push(setTimeout(() => this.playIcon(i), 120));
  }

  /** شفافية الخطوة بحسب بعدها عن الوسط: الخمس ظاهرة، وما بعدها يتلاشى سريعاً وهو يدخل أو يخرج من طرف العجلة */
  private fade(d: number) {
    const a = Math.abs(d), side = this.side;
    return a <= side ? 1 - a * 0.16 : Math.max(0, (1 - side * 0.16) * (1 - (a - side) / 0.6));
  }

  /**
   * يضع كل خطوة ووصلة في مكانها من العجلة: في العمق على قوس والوسطى مكبّرة، وأفقياً بمسافات متساوية على الشاشة
   * (الموضع الأفقي مضروب في عكس تصغير المنظور، فالبعيدة تصغر ولا تقترب من الوسط فتبقى الطرفيتان عند الحافتين)
   */
  private render() {
    const slot = this.slot;
    const z = (d: number) => -DEPTH * d * d, x = (d: number) => -d * slot * (PERSPECTIVE - z(d)) / PERSPECTIVE;
    this.items().forEach((ref, i) => {
      const el = ref.nativeElement, d = i - this.pos, opacity = this.fade(d);
      const scale = 1 + GROW * smooth(Math.max(0, 1 - Math.abs(d)));
      el.style.transform = `translate3d(${x(d)}px, 0, ${z(d)}px) scale(${scale})`;
      el.style.opacity = String(opacity);
      el.style.visibility = opacity > 0.01 ? '' : 'hidden';
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
    });
    // الوصلة من الخطوة i إلى i+1: طولها وميلها من موقعي الدائرتين على القوس، وتظهر بشفافية أقرب طرفيها إلى الوسط
    // (فوصلة الطرفية إلى خطوة مخفية تمتد إلى الحافة وتذوب فيها)
    this.segs().forEach((ref, i) => {
      const el = ref.nativeElement, d = i - this.pos;
      const dx = x(d) - x(d + 1), dz = z(d + 1) - z(d), length = Math.hypot(dx, dz);
      el.style.width = `${length}px`;
      el.style.left = `calc(50% - ${length}px)`;
      el.style.transform = `translate3d(${x(d)}px, 0, ${z(d)}px) rotateY(${Math.atan2(dz, dx)}rad)`;
      el.style.opacity = String(Math.max(this.fade(d), this.fade(d + 1)));
    });
    this.centered.set(Math.round(this.pos));
  }

  steps = computed<ChainStep[]>(() => {
    const c = this.chain();
    const stage = c.diwanStage;
    // خطوة ثابتة بعد الرد؛ الأوامر الأقدم من معاملات الديوان بلا معاملة فلا تظهر لها
    const diwan: ChainStep[] = c.diwanId || !c.startOrderId ? [{
      key: 'diwan', label: 'معاملة الديوان', number: c.diwanNumber ?? null,
      status: stage ? DIWAN_TONE[stage] ?? 2 : null,
      statusName: stage ? DIWAN_STAGES[stage] : '', link: c.diwanId ? `/studies/diwan/${c.diwanId}` : null
    }] : [];
    const all: ChainStep[] = [
      { key: 'requests', label: 'طلب تجهيز الدراسة', number: c.requestNumber, status: c.requestStatus, statusName: docStatusName(c.requestStatus), link: `/studies/requests/${c.requestId}` },
      { key: 'assignments', label: 'التكليف الداخلي', number: c.assignmentNumber, status: c.assignmentStatus, statusName: docStatusName(c.assignmentStatus), link: c.assignmentId ? `/studies/assignments/${c.assignmentId}` : null },
      { key: 'responses', label: 'إشعار الرد', number: c.responseId ? (this.responseNumber() ?? this.memory.responseNumber(c.responseId) ?? 'إشعار الرد') : null, status: c.responseStatus, statusName: docStatusName(c.responseStatus), link: c.responseId ? `/studies/responses/${c.responseId}` : null },
      ...diwan,
      { key: 'startOrders', label: 'أمر البدء', number: c.startOrderNumber, status: c.startOrderStatus, statusName: docStatusName(c.startOrderStatus), link: c.startOrderId ? `/studies/start-orders/${c.startOrderId}` : null },
      { key: 'project', label: 'المشروع', number: c.projectCode, status: c.projectStatus ? PROJECT_TONE[c.projectStatus] : null, statusName: c.projectStatus ? PROJECT_STATUS_NAMES[c.projectStatus] : '', link: c.projectId ? `/studies/projects/${c.projectId}` : null }
    ];
    // خطوات المشروع الإلزامية بعده متى وُجد (خادم أقدم لا يرسل الخطوة: لا عقد):
    // الجودة ← المخطط (رفعه واعتماده بالتواقيع) ← الطباعة والأرشفة ← تأكيد التسليم
    if (c.projectId && c.projectQualityPhase) {
      const phase = c.projectQualityPhase, approved = !!c.projectScheduleApproved;
      all.push(qualityStep(c.projectId, phase, !!c.projectQualityReturned, !!c.projectQualityAwaitingBranchHead), scheduleStep(c.projectId, phase, approved),
        archiveStep(c.projectId, phase, approved), handoverStep(c.projectId, phase, c.projectStatus));
    }
    // الفرع الجغرافي بالسلسلة كاملة (2026-11-29)؛ مشروع إحالة مباشرة قديم بلا تكليف: الطلب ثم المشروع ثم خطواته
    return c.track === 2 && c.projectId && !c.assignmentId
      ? all.filter(s => !['assignments', 'responses', 'diwan', 'startOrders'].includes(s.key)) : all;
  });
}
