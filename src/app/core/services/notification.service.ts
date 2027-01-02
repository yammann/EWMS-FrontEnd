import { Injectable, inject, signal } from '@angular/core';
import { Subject, Subscription, debounceTime, interval, tap, catchError, EMPTY } from 'rxjs';
import type { HubConnection } from '@microsoft/signalr';
import {
  AppPermission,
  AppPermissionName,
  SUPERVISION_ACCEPTANCE_PROGRESS,
} from '@core/constants/access';
import { ApiService } from '@core/services/api.service';
import { CLIENT_ID } from '@core/services/client-id';
import { AppNotification } from '@core/models/notification.models';
import { PagedResult } from '@core/models/paged-result.model';

// الاتصال اللحظي عبر SignalR هو الأساس؛ الاستعلام الدوري البطيء احتياط فقط (لو انقطع الاتصال)
const HUB_URL = '/hubs/notifications';
const FALLBACK_POLL_MS = 60_000;
const TOAST_MS = 7_000;
/** الرسالة الترحيبية تبقى أطول (قد تبلغ 500 حرف) */
const WELCOME_TOAST_MS = 12_000;
/** نوع محلي (لا يأتي من الخادم): نافذة الرسالة الترحيبية عند الدخول */
export const WELCOME_TOAST_TYPE = 'Welcome';
const MAX_TOASTS = 4;
/** هدوء بعد آخر إشعار قبل أن تعيد الصفحات تحميل بياناتها كلها (changes$) */
export const RELOAD_QUIET_MS = 1_000;

/**
 * بث «تغيّرت البيانات» (API/Hubs/SignalRDataChangePublisher): المجالات، ومفاتيح «Type:Id» للسجلات المتغيّرة وأسلافها
 * في مجالها (null = غير معروفة: كل صفحة في المجال تعيد التحميل)، ومعرّف التبويب الذي أحدثه.
 */
export interface DataChange {
  topics: string[];
  keys: string[] | null;
  origin: string | null;
}
/** مهلة تجميع تغييرات الاشتراك قبل إرسالها للخادم (فتح صفحة يسجّل عدة مكوّنات في اللحظة نفسها) */
const WATCH_DEBOUNCE_MS = 50;
/** مجال يعني «كل شيء» (بعد إعادة الاتصال) */
export const ALL_TOPICS = '*';

export interface NotificationToast {
  notification: AppNotification;
  timer: ReturnType<typeof setTimeout>;
  /** مدة الظهور (لشريط التقدّم) */
  ms: number;
}

@Injectable({ providedIn: 'root' })
export class NotificationService {
  private api = inject(ApiService);
  private hub?: HubConnection;
  /** SignalR (~70KB) يُحمَّل عند أول بدء اتصال فقط — خارج الحزمة الأولى (صفحة الدخول لا تحتاجه) */
  private starting = false;
  private polling?: Subscription;

  unreadCount = signal(0);
  toasts = signal<NotificationToast[]>([]);
  /** أرقام النوافذ المحلية (الرسالة الترحيبية) سالبة كي لا تتعارض مع أرقام الإشعارات */
  private localToastId = -1;
  connected = signal(false);
  /** كل إشعار يصل لحظياً — تشترك به الصفحات لتحديث قوائمها بدون إعادة تحميل */
  incoming$ = new Subject<AppNotification>();
  /**
   * للصفحات التي تعيد تحميل بياناتها كلها مع أي إشعار (اللوحات، إحصائيات الإجازات): الإشعارات المتتابعة
   * (دفعة يرسلها الخادم لعدة سجلات معاً) تُجمع في إشارة واحدة بعد هدوئها، فيُطلب التحميل مرة لا مرة لكل إشعار.
   * الصفحات التي تصفّي بنوع الإشعار أو تحدّث سجلاً واحداً تبقى على incoming$.
   */
  changes$ = this.incoming$.pipe(debounceTime(RELOAD_QUIET_MS));
  /** نقر على إشعار سطح المكتب — الواجهة تقرر أين تنتقل */
  desktopClick$ = new Subject<AppNotification>();
  /**
   * «تغيّرت البيانات» من الخادم بعد أي حفظ (من أي مستخدم): مجالات فقط. الصفحات تشترك عبر liveReload.
   * التغيير الذي أحدثه هذا التبويب لا يصل (صفحته أعادت التحميل بعد الحفظ)، وبعد انقطاع الاتصال يصل «*» = كل المجالات.
   */
  dataChanged$ = new Subject<DataChange>();
  /** المجالات التي تعرضها المكوّنات المفتوحة الآن (عدد المشتركين بكل مجال) — الخادم يرسل لهذا التبويب تغييراتها فقط */
  private watched = new Map<string, number>();
  private watchTimer?: ReturnType<typeof setTimeout>;
  /** هل للمستخدم إشعارات (ViewNotifications)؟ القناة لكل مسجّل، والعدّاد لمن يملكها فقط */
  private notifies: () => boolean = () => true;
  private everConnected = false;

  /**
   * اشتراك مكوّن بمجالات «تغيّرت البيانات» (liveReload يستدعيه)؛ يعيد دالة الإلغاء.
   * الخادم يضم التبويب إلى مجموعات هذه المجالات فقط، فلا يصله بث عن مجالات لا يعرضها.
   */
  watch(topics: readonly string[]): () => void {
    for (const t of topics) this.watched.set(t, (this.watched.get(t) ?? 0) + 1);
    this.sendWatch();
    let done = false;
    return () => {
      if (done) return;
      done = true;
      for (const t of topics) {
        const n = (this.watched.get(t) ?? 1) - 1;
        if (n > 0) this.watched.set(t, n);
        else this.watched.delete(t);
      }
      this.sendWatch();
    };
  }

  /** يرسل للخادم القائمة الكاملة (تستبدل السابقة) بعد هدوء قصير؛ وعند كل اتصال جديد تُرسل من جديد (المجموعات لا تبقى بعد الانقطاع) */
  private sendWatch(now = false) {
    clearTimeout(this.watchTimer);
    const send = () => {
      if (!this.connected() || !this.hub) return;
      this.hub.invoke('Watch', [...this.watched.keys()].sort()).catch(() => undefined);
    };
    if (now) send();
    else this.watchTimer = setTimeout(send, WATCH_DEBOUNCE_MS);
  }

  my(unreadOnly = false) {
    return this.api.get<AppNotification[]>(`/Notifications/My?unreadOnly=${unreadOnly}`);
  }

  /** صفحة من إشعاراتي (الأحدث أولاً) مع العدد الكلي — لصفحة الإشعارات */
  page(unreadOnly: boolean, page: number, pageSize: number) {
    return this.api.get<PagedResult<AppNotification>>(
      `/Notifications/Page?unreadOnly=${unreadOnly}&page=${page}&pageSize=${pageSize}`,
    );
  }

  refreshCount() {
    return this.api
      .get<number>('/Notifications/UnreadCount')
      .pipe(tap((count) => this.unreadCount.set(count)));
  }

  markAsRead(id: number) {
    return this.api
      .put<unknown>(`/Notifications/MarkAsRead/${id}`, {})
      .pipe(tap(() => this.unreadCount.update((c) => Math.max(0, c - 1))));
  }

  markAllAsRead() {
    return this.api
      .put<unknown>('/Notifications/MarkAllAsRead', {})
      .pipe(tap(() => this.unreadCount.set(0)));
  }

  /* =====================================================
   * الاتصال اللحظي
   * ===================================================== */
  /**
   * القناة لكل مستخدم مسجّل (التحديث الفوري للجميع)؛ notifies = هل يملك ViewNotifications: بدونها لا عدّاد ولا إشعارات
   * (والخادم لا يضمّه إلى مجموعة إشعاراته أصلاً).
   */
  async start(accessToken: () => string, notifies: () => boolean = () => true) {
    this.notifies = notifies;
    if (this.hub || this.starting) return;
    this.starting = true;
    const { HubConnectionBuilder, HubConnectionState, LogLevel } =
      await import('@microsoft/signalr');
    // أُوقفت الخدمة (تسجيل خروج) أثناء تحميل المكتبة
    if (!this.starting) return;
    this.starting = false;

    this.hub = new HubConnectionBuilder()
      .withUrl(HUB_URL, { accessTokenFactory: accessToken })
      .withAutomaticReconnect([0, 2_000, 5_000, 10_000, 30_000])
      .configureLogging(LogLevel.Warning)
      .build();

    this.hub.on('notification', (n: AppNotification) => this.receive(n));
    this.hub.on('changed', (c: DataChange) => {
      if (c?.origin === CLIENT_ID || !Array.isArray(c?.topics)) return;
      this.dataChanged$.next({
        topics: c.topics,
        keys: Array.isArray(c.keys) ? c.keys : null,
        origin: c.origin ?? null,
      });
    });
    this.hub.onreconnected(() => this.connectedAgain());
    this.hub.onreconnecting(() => this.connected.set(false));
    this.hub.onclose(() => this.connected.set(false));

    this.connect();
    this.syncCount();
    this.polling = interval(FALLBACK_POLL_MS).subscribe(() => {
      this.syncCount();
      // الاتصال أُغلق نهائياً (مثلاً الخادم كان متوقفاً) — نحاول من جديد
      if (this.hub?.state === HubConnectionState.Disconnected) this.connect();
    });
  }

  stop() {
    this.starting = false;
    this.polling?.unsubscribe();
    this.polling = undefined;
    this.hub?.stop();
    this.hub = undefined;
    this.everConnected = false;
    clearTimeout(this.watchTimer);
    this.connected.set(false);
    this.unreadCount.set(0);
    this.toasts().forEach((t) => clearTimeout(t.timer));
    this.toasts.set([]);
  }

  private connect() {
    this.hub
      ?.start()
      .then(() => {
        if (this.everConnected) {
          this.connectedAgain();
          return;
        }
        this.everConnected = true;
        this.connected.set(true);
        this.sendWatch(true);
      })
      .catch(() => this.connected.set(false));
  }

  /**
   * بعد انقطاع (إعادة اتصال تلقائية، أو اتصال جديد بعد إغلاق نهائي): المجموعات ضاعت فتُرسل من جديد،
   * وقد فاتتنا إشعارات وتغييرات — نزامن العدد، والصفحات المفتوحة تعيد التحميل («*» = كل المجالات).
   */
  private connectedAgain() {
    this.connected.set(true);
    this.sendWatch(true);
    this.syncCount();
    this.dataChanged$.next({ topics: [ALL_TOPICS], keys: null, origin: null });
  }

  private syncCount() {
    if (!this.notifies()) return;
    this.refreshCount()
      .pipe(catchError(() => EMPTY))
      .subscribe();
  }

  private receive(n: AppNotification) {
    this.unreadCount.update((c) => c + 1);
    this.incoming$.next(n);
    this.showToast(n);
    this.showDesktop(n);
  }

  /* =====================================================
   * النوافذ المنبثقة داخل التطبيق
   * ===================================================== */
  private showToast(n: AppNotification, ms = TOAST_MS) {
    const timer = setTimeout(() => this.dismissToast(n.id), ms);
    this.toasts.update((list) => {
      const next = [{ notification: n, timer, ms }, ...list];
      next.slice(MAX_TOASTS).forEach((t) => clearTimeout(t.timer));
      return next.slice(0, MAX_TOASTS);
    });
  }

  /**
   * نافذة محلية للرسالة الترحيبية (عند الدخول أو معاينتها في إعدادات النظام): بشكل الإشعارات نفسه،
   * ورقمها سالب فلا تُعلَّم مقروءة ولا تُفتح صفحة عند النقر، ولا تدخل قائمة الإشعارات ولا عدّادها.
   */
  showWelcome(title: string, message: string) {
    this.showToast(
      {
        id: this.localToastId--,
        title,
        message,
        type: WELCOME_TOAST_TYPE,
        relatedEntityType: null,
        relatedEntityId: null,
        isRead: true,
        createdAt: new Date().toISOString(),
        readAt: null,
      },
      WELCOME_TOAST_MS,
    );
  }
  dismissToast(id: number) {
    this.toasts.update((list) => {
      list.filter((t) => t.notification.id === id).forEach((t) => clearTimeout(t.timer));
      return list.filter((t) => t.notification.id !== id);
    });
  }

  /* =====================================================
   * إشعارات سطح المكتب (عندما يكون التبويب في الخلفية)
   * ===================================================== */
  desktopSupported() {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  desktopPermission(): NotificationPermission | 'unsupported' {
    return this.desktopSupported() ? Notification.permission : 'unsupported';
  }

  requestDesktopPermission() {
    if (!this.desktopSupported()) return Promise.resolve('denied' as NotificationPermission);
    return Notification.requestPermission();
  }

  private showDesktop(n: AppNotification) {
    if (!this.desktopSupported() || Notification.permission !== 'granted' || !document.hidden)
      return;
    const desktop = new Notification(n.title, {
      body: n.message,
      tag: `ewms-${n.id}`,
      lang: 'ar',
      dir: 'rtl',
    });
    desktop.onclick = () => {
      window.focus();
      desktop.close();
      this.desktopClick$.next(n);
    };
  }
}

/** صفحة كل مستند دراسة يشير إليه إشعار (RelatedEntityType = «Study» + نوع المستند) */
const STUDY_PAGES: Record<string, string> = {
  StudyRequest: '/studies/requests',
  StudyAssignment: '/studies/assignments',
  StudyResponse: '/studies/responses',
  StudyStartOrder: '/studies/start-orders',
  StudyDesignApproval: '/studies/design-approvals',
  StudyProject: '/studies/projects',
  StudyDiwanTransaction: '/studies/diwan',
};

/** صفحة كل سجل إشراف يشير إليه إشعار؛ الوجهة من RelatedEntityType لا من نوع الإشعار (النوع الواحد له أكثر من وجهة) */
const SUPERVISION_PAGES: Record<string, string> = {
  SupervisionProject: '/supervision/projects',
  SupervisionContract: '/supervision/contracts',
  SupervisionVisit: '/supervision/visits',
  SupervisionTender: '/supervision/tenders',
  // الإشعار لا يحمل نوع الوثيقة: مسار وسيط يقرأ نوعها ثم يفتح صفحته
  SupervisionDocument: '/supervision/open',
};
/** إشعارات المشروع والعقد التي تخص تبويباً بعينه في صفحتهما */
const SUPERVISION_TABS: Record<string, string> = {
  SupervisionGuaranteeExpiring: 'guarantees',
  SupervisionFindingsOverdue: 'findings',
  SupervisionQuantitiesConsumed: 'quantities',
  SupervisionNextStep: 'acceptance',
  SupervisionWarrantyEnding: 'acceptance',
};

/** الوجهة عند فتح الإشعار: طلبات تنتظر قرار المدير → المراجعة، وبقية إشعارات الإجازات → «إجازاتي»، وغيرها → الملف الشخصي */
export function notificationRoute(
  n: AppNotification,
  canReview: boolean,
  hasPermission?: (permission: AppPermissionName) => boolean,
): string {
  if (n.relatedEntityType === 'AssignedTask' && n.relatedEntityId)
    return `/task-board?task=${n.relatedEntityId}`;
  if (n.relatedEntityType === 'TaskRecurrence') return '/task-board/recurring';
  if (n.relatedEntityType === 'StudyTask') return '/studies/my-tasks';
  if (n.relatedEntityType === 'StudyProjectApproval') return '/studies/approvals';
  // خطوتا ما بعد الجدول الزمني لتنفيذ المشروع (2026-12-05): مخططات جاهزة للطباعة ← صفحة الأرشفة، وتسليم بانتظار توقيعك ← صفحة التسليم
  if (n.relatedEntityType === 'StudyProjectArchive' && n.relatedEntityId)
    return `/studies/projects/${n.relatedEntityId}/archive`;
  if (n.relatedEntityType === 'StudyProjectHandover' && n.relatedEntityId)
    return `/studies/projects/${n.relatedEntityId}/handover`;
  // حان دورك في تواقيع الجدول الزمني لتنفيذ المشروع (2026-12-10): تبويب المخطط في صفحة المشروع
  if (
    n.type === 'StudyApprovalRequested' &&
    n.relatedEntityType === 'StudyProject' &&
    n.relatedEntityId
  ) {
    return `/studies/projects/${n.relatedEntityId}?tab=schedule`;
  }
  if (
    n.type === 'StudyProjectReactivated' &&
    n.relatedEntityType === 'StudyProject' &&
    hasPermission &&
    !hasPermission(AppPermission.ViewStudyProjects)
  ) {
    return hasPermission(AppPermission.UpdateStudyTaskProgress)
      ? '/studies/my-tasks'
      : '/notifications';
  }
  const study = n.relatedEntityType ? STUDY_PAGES[n.relatedEntityType] : undefined;
  if (study && n.relatedEntityId) return `${study}/${n.relatedEntityId}`;
  // دراسة سُلّمت: قائمة «جاهز للتنفيذ» (الرقم رقم الدراسة، لا مشروع إشراف)
  if (n.relatedEntityType === 'SupervisionReadyStudies') return '/supervision/projects?tab=ready';
  const supervision = n.relatedEntityType ? SUPERVISION_PAGES[n.relatedEntityType] : undefined;
  if (supervision && n.relatedEntityId) {
    // قسم له وثيقة من الاستلام ولا يرى العقود: خطوات الاستلام وحدها
    if (
      n.relatedEntityType === 'SupervisionContract' &&
      hasPermission &&
      !hasPermission(AppPermission.ViewSupervisionContracts)
    ) {
      return SUPERVISION_ACCEPTANCE_PROGRESS.some(hasPermission)
        ? `${supervision}/${n.relatedEntityId}/acceptance`
        : '/notifications';
    }
    // متابع المشروع قد لا يرى التعاقد، والإشعار لا يحمل رقم مشروعه
    if (
      n.relatedEntityType === 'SupervisionTender' &&
      hasPermission &&
      !hasPermission(AppPermission.ViewSupervisionTenders)
    )
      return '/notifications';
    // «خطوة تالية» لأكثر من شيء، ومنها أمر معتمد ينتظر ملحقه: وجهته تبويب الأوامر لا الاستلام
    const tab =
      n.type === 'SupervisionNextStep' && n.title?.includes('ملحق')
        ? 'changes'
        : SUPERVISION_TABS[n.type];
    return `${supervision}/${n.relatedEntityId}${tab ? `?tab=${tab}` : ''}`;
  }
  if (n.relatedEntityType === 'ToDoList' && n.relatedEntityId)
    return `/todo-lists/${n.relatedEntityId}`;
  if (n.relatedEntityType === 'MaintenanceRequest' && n.relatedEntityId)
    return `/maintenance/requests/${n.relatedEntityId}`;
  if (n.relatedEntityType === 'MyMaintenanceRequest' && n.relatedEntityId)
    return `/maintenance/mine?request=${n.relatedEntityId}`;
  if (n.relatedEntityType === 'SparePart' && n.relatedEntityId)
    return `/maintenance/parts?part=${n.relatedEntityId}`;
  if (n.relatedEntityType === 'MaintenanceTask' && n.relatedEntityId)
    return `/maintenance/tasks?task=${n.relatedEntityId}`;
  const reviewTypes = [
    'VacationSubmitted',
    'VacationForwardedToBranchManager',
    'VacationCancelled',
  ];
  if (n.relatedEntityType === 'Vacation')
    return reviewTypes.includes(n.type) && canReview ? '/vacations/review' : '/vacations/my';
  return '/profile';
}
