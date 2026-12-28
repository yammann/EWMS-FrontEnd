import { DestroyRef, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter } from 'rxjs';
import { ALL_TOPICS, DataChange, NotificationService } from '@core/services/notification.service';
import { UiActivityService } from '@core/services/ui-activity.service';

/**
 * مجالات البث اللحظي «تغيّرت البيانات» — مرآة Infrastructure/Persistence/Data/DataChangeTopics.cs في الخادم
 * (أي مجال جديد يُضاف في الطرفين). كل كيان في قاعدة البيانات ينتمي إلى واحد منها (اختبار DataChangeBroadcastTests).
 */
export type LiveTopic =
  | 'org' // الفروع والأقسام والمكاتب والمستخدمون والأدوار والتواقيع
  | 'vacations' // الإجازات وأنواعها والعطل
  | 'settings' // الرسائل الترحيبية وإعدادات الدوام
  | 'devices' // المواقع والأجهزة والتركيبات
  | 'maintenance' // طلبات الصيانة ومهامها وقطع الغيار وجداولها المساعدة
  | 'map' // طبقات الفروع وسجلاتها
  | 'tasks' // لوحة المهام والقوالب والتكرار
  | 'todo' // مفكرتي
  | 'studies' // الدراسات المركزية كلها
  | 'supervision' // الإشراف الهندسي: المشاريع والعقود والكفالات والوثائق والزيارات والمقاولون
  | 'reports'; // سجل التصدير

/** هدوء قصير يجمع تغييرات متتابعة (عدة طلبات حفظ من مستخدم آخر) في تحميل واحد */
export const LIVE_QUIET_MS = 400;

/** مهلة بعد الإفلات قبل تحميل مؤجَّل: تترك للصفحة تحديثها المتفائل وطلبها */
const AFTER_DROP_MS = 600;

export interface LiveReloadOptions {
  /**
   * صفحة تفاصيل: مفاتيح ما تعرضه — «StudyProject:13» لسجل بعينه، أو اسم نوع وحده «StageTask» لأي سجل منه.
   * الخادم يرسل مع كل تغيير مفتاح السجل وأسلافه في مجاله (مهمة ← مرحلة ← مشروع ← … ← طلب الدراسة)،
   * فتعيد الصفحة التحميل حين يخصها التغيير فقط. بلا مفاتيح (أو قائمة فارغة قبل معرفة السجل) = كل تغيير في المجال.
   * تُقرأ عند وصول كل تغيير، فلتكن دالة على إشارات الصفحة.
   */
  keys?: () => readonly string[];
  /**
   * التحميل يُؤجَّل ما دامت ترجع true ثم يجري مرة واحدة عند زوالها. تُقرأ داخل effect، فلتكن مبنية على إشارات.
   * (النوافذ المنبثقة والسحب مؤجَّلة تلقائياً لكل صفحة — هذا لحالات الصفحة الخاصة)
   */
  pausedWhile?: () => boolean;
}

/** هل يخص التغيير ما تعرضه الصفحة؟ */
export function changeConcerns(
  change: DataChange,
  topics: readonly string[],
  keys: readonly string[] | undefined,
): boolean {
  if (change.topics.includes(ALL_TOPICS)) return true;
  if (!change.topics.some((t) => topics.includes(t))) return false;
  if (!keys?.length || !change.keys) return true;
  const changed = change.keys;
  return keys.some((k) =>
    k.includes(':') ? changed.includes(k) : changed.some((c) => c.startsWith(k + ':')),
  );
}

/**
 * التحديث اللحظي للصفحة: يعيد تحميل بياناتها كلما حفظ أي مستخدم شيئاً يخصها، بلا تحديث للمتصفح.
 * يُستدعى في سياق الحقن (حقل أو constructor في المكوّن) ويتوقف عند إغلاق الصفحة:
 *   `constructor() { liveReload('studies', () => this.load(), { keys: () => [`StudyProject:${this.id()}`] }); }`
 * - يشترك التبويب لدى الخادم بمجالات صفحاته المفتوحة فقط (NotificationHub.Watch)، فلا يصله بث عن غيرها.
 * - التبويب المخفي لا يحمّل؛ يحمّل مرة واحدة عند العودة إليه. وكذلك أثناء نافذة منبثقة مفتوحة أو سحب جارٍ:
 *   يُؤجَّل التحميل حتى تُغلق النافذة أو يُفلت العنصر، فلا تتغيّر البيانات تحت نموذج يملؤه المستخدم.
 * - التحميل صامت من جهة الصفحة: يجب أن يُبقي البيانات الحالية ظاهرة ولا يفرّغ النماذج (load التي تعيد القائمة فقط).
 * - صفحات CrudPage تمرّر `live` في إعداداتها بدل هذا.
 */
export function liveReload(
  topics: LiveTopic | readonly LiveTopic[],
  reload: () => void,
  options: LiveReloadOptions = {},
) {
  const list: readonly string[] = typeof topics === 'string' ? [topics] : topics;
  const destroyRef = inject(DestroyRef);
  const service = inject(NotificationService);
  const activity = inject(UiActivityService);
  let pending = false;

  const blocked = () =>
    (typeof document !== 'undefined' && (document.hidden || dragging())) ||
    activity.modalOpen() ||
    !!options.pausedWhile?.();
  const run = () => {
    if (blocked()) {
      pending = true;
      return;
    }
    pending = false;
    reload();
  };

  destroyRef.onDestroy(service.watch(list));
  service.dataChanged$
    .pipe(
      filter((c) => changeConcerns(c, list, options.keys?.())),
      debounceTime(LIVE_QUIET_MS),
      takeUntilDestroyed(destroyRef),
    )
    .subscribe(run);

  // زوال ما أجّل التحميل: إغلاق النافذة، أو حالة الصفحة الخاصة
  effect(() => {
    if (activity.modalOpen() || options.pausedWhile?.()) return;
    untracked(() => {
      if (pending) run();
    });
  });

  if (typeof document !== 'undefined') {
    // العودة إلى التبويب المخفي، أو الإفلات بعد سحب (CDK لا يتيح إشارة عامة للسحب فيُعرف من معاينته في body)
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onVisible = () => {
      if (pending && !document.hidden) run();
    };
    const onDrop = () => {
      if (pending) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (pending) run();
        }, AFTER_DROP_MS);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    document.addEventListener('pointerup', onDrop, true);
    destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      document.removeEventListener('pointerup', onDrop, true);
      clearTimeout(timer);
    });
  }
}

/** سحب جارٍ (معاينة CDK في body): استبدال القائمة تحت يد المستخدم يربك الإفلات */
function dragging() {
  return !!document.querySelector('.cdk-drag-preview');
}
