import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { AuthService } from '@core/services/auth.service';
import { liveReload } from '@core/services/live-reload';
import { NotificationService } from '@core/services/notification.service';
import { SigningQueueService } from '@core/services/signing-queue.service';
import { NotificationToasts } from './notification-toasts';
import { ConfirmHost } from '@shared/ui/confirm-host';
import { TruncationTipService } from '@shared/ui/truncation-tip.service';
import { Logo } from '@shared/ui/logo';
import { Icon, IconName } from '@shared/ui/icon';
import { AppearanceMenu } from './appearance-menu';
import { SidebarClock } from './sidebar-clock';
import { BackButton } from '@shared/ui/back-button';
import { WorkdayCompanion, WorkdayPrayerChip, WorkdayTicker } from '@features/workday';
import { hasOpenModal } from '@shared/ui/modal';
import { roleLabel } from '@core/utils/roles';
import { readJson, writeJson } from '@core/utils/storage';
import {
  AppPermission,
  AppPermissionName,
  MANAGE_DEPARTMENTS,
  MANAGE_MAINTENANCE_LOOKUPS,
  MANAGE_VACATION_TYPES,
  VACATION_STATS,
  DEVICE_ACCESS,
  SITE_ACCESS,
  MAP_LAYER_ACCESS,
  DASHBOARD_ACCESS,
  TASK_ASSIGN,
  REPORT_ACCESS,
  MY_VACATIONS_ACCESS,
  MANAGE_STUDY_LOOKUPS,
  STUDY_DOCUMENTS_VIEW,
  STUDY_SIGN,
  SUPERVISION_ACCEPTANCES_PAGE,
  SUPERVISION_CONTRACTS_PAGE,
  SUPERVISION_DOCUMENTS_VIEW,
  SUPERVISION_MONITORING_PAGE,
  SUPERVISION_PROJECTS_PAGE,
  SUPERVISION_SETTINGS_PAGE,
  SUPERVISION_SIGN,
  SUPERVISION_VISITS_VIEW,
} from '@core/constants/access';

const SIDEBAR_KEY = 'ewms_sidebar';
/** عرض الشاشة الذي تتحول عنده القائمة إلى أزرار تُفتح بزر «القائمة» (مطابق لـ @media في main-layout-compact.scss) */
const COMPACT_QUERY = '(max-width: 860px)';
/** «تقليل الحركة» في إعدادات النظام */
const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

interface NavItem {
  path: string;
  label: string;
  icon: IconName;
  exact?: boolean;
  /** عدد ينتظر المستخدم في الصفحة؛ صفر = بلا شارة */
  badge?: number;
}
/** icon: أيقونة القسم في السايدبار المطوي (تنسدل تحتها أيقونات صفحاته) */
interface NavSection {
  id:
    | 'main'
    | 'tasks'
    | 'vacations'
    | 'studies'
    | 'supervision'
    | 'maintenance'
    | 'sites'
    | 'devices'
    | 'reports'
    | 'admin';
  title: string;
  icon: IconName;
  items: NavItem[];
}

@Component({
  selector: 'app-main-layout',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NotificationToasts,
    ConfirmHost,
    Logo,
    Icon,
    AppearanceMenu,
    BackButton,
    SidebarClock,
    WorkdayTicker,
    WorkdayPrayerChip,
  ],
  templateUrl: './main-layout.html',
  styleUrls: [
    './main-layout.scss',
    './main-layout-head.scss',
    './main-layout-rail.scss',
    './main-layout-motion.scss',
    './main-layout-compact.scss',
  ],
  host: { '(document:keydown.escape)': 'closeMenu()', '(window:resize)': 'placeIndicator(false)' },
})
export class MainLayout {
  private auth = inject(AuthService);
  private notifications = inject(NotificationService);
  private signingQueue = inject(SigningQueueService);
  user = this.auth.currentUser;
  unreadCount = this.notifications.unreadCount;
  canNotify = computed(() => this.auth.hasPermission(AppPermission.ViewNotifications));
  roleLabel = roleLabel;
  /** للنافبار: الحرف الأول للصورة الرمزية */
  private displayName = computed(() => (this.user()?.fullName || this.user()?.email || '').trim());
  initial = computed(() => this.displayName().charAt(0).toUpperCase() || '؟');

  constructor() {
    inject(TruncationTipService).start(); // تعليق النص الكامل للمقصوص في كل الصفحات
    // اتصال لحظي (SignalR) لكل مستخدم مسجّل: التحديث الفوري للصفحات للجميع (قرار المستخدم 2026-12-06)،
    // والإشعارات والعدّاد لمن يملك ViewNotifications فقط (الخادم لا يرسلها لغيره)
    void this.notifications.start(
      () => this.auth.getToken() ?? '',
      () => this.canNotify(),
    );
    // الرسالة الترحيبية لهذا الدخول: تظهر أولاً في رفيق الدوام وسط الشريط (2026-12-06، كانت إشعاراً منبثقاً)، مرة واحدة ثم تُفرَّغ
    const companion = inject(WorkdayCompanion);
    effect(() => {
      const welcome = this.auth.welcome();
      if (welcome)
        untracked(() => {
          this.auth.welcome.set(null);
          companion.announce(welcome.title, welcome.message, 'greeting');
        });
    });
    if (this.auth.hasAnyPermission(SUPERVISION_SIGN)) {
      this.signingQueue.refresh();
      liveReload('supervision', () => this.signingQueue.refresh());
    }
    this.loadSidebar();
    this.watchCompact();
    // اختيار رابط يغلق القائمة على الشاشات الصغيرة
    effect(() => {
      this.url();
      untracked(() => {
        this.menuOpen.set(false);
        setTimeout(() => this.placeIndicator(true));
      });
    });
    // تغيّر الروابط (الصلاحيات) أو أول رسم: المؤشر يتبع الروابط أثناء حركة ظهورها
    effect(() => {
      this.sections();
      untracked(() => setTimeout(() => this.followIndicator()));
    });
    afterNextRender(() => this.followIndicator(700));
    // الصلاحيات الفعّالة قد تتغيّر بعد تسجيل الدخول (إسناد خدمة لوحدتي، تعديل دوري)
    this.auth.refreshPermissions();
  }

  /* =====================================================
   * السايدبار: الروابط حسب الصلاحيات، أقسام قابلة للطي، ووضع الأيقونات فقط
   * ===================================================== */
  private router = inject(Router);
  private url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  readonly sections = computed<NavSection[]>(() => {
    const can = (p: AppPermissionName) => this.auth.hasPermission(p);
    const canAny = (list: readonly AppPermissionName[]) => this.auth.hasAnyPermission(list);
    const all: NavSection[] = [
      {
        id: 'main',
        title: '',
        icon: 'home',
        items: [
          canAny(DASHBOARD_ACCESS) && {
            path: '/',
            label: 'لوحة المتابعة',
            icon: 'home',
            exact: true,
          },
        ].filter(Boolean) as NavItem[],
      },
      {
        id: 'tasks',
        title: 'المهام',
        icon: 'checklist',
        items: [
          can(AppPermission.ViewTaskBoard) && {
            path: '/task-board',
            label: 'لوحة المهام',
            icon: 'board',
            exact: true,
          },
          can(AppPermission.ViewToDoLists) && {
            path: '/todo-lists',
            label: 'مفكرتي',
            icon: 'clipboard',
          },
          canAny(TASK_ASSIGN) && {
            path: '/task-board/recurring',
            label: 'المهام الدورية والقوالب',
            icon: 'calendar',
          },
          can(AppPermission.ViewTaskStats) && {
            path: '/task-board/stats',
            label: 'إحصائيات المهام',
            icon: 'chart',
          },
        ].filter(Boolean) as NavItem[],
      },
      {
        id: 'vacations',
        title: 'الإجازات',
        icon: 'suitcase',
        items: [
          canAny(MY_VACATIONS_ACCESS) && { path: '/vacations/my', label: 'إجازاتي', icon: 'beach' },
          this.auth.canReviewVacations() && {
            path: '/vacations/review',
            label: 'مراجعة الإجازات',
            icon: 'check',
          },
          canAny(VACATION_STATS) && {
            path: '/vacations/stats',
            label: 'إحصائيات الإجازات',
            icon: 'chart',
          },
          canAny(MANAGE_VACATION_TYPES) && {
            path: '/vacation-types',
            label: 'أنواع الإجازات',
            icon: 'tag',
          },
          can(AppPermission.ViewHolidays) && {
            path: '/vacations/holidays',
            label: 'العطل الرسمية',
            icon: 'calendar',
          },
        ].filter(Boolean) as NavItem[],
      },
      // فرع الدراسات المركزية: تُضاف صفحاته هنا مع كل مرحلة من بناء الواجهة
      {
        id: 'studies',
        title: 'الدراسات',
        icon: 'ruler',
        items: [
          can(AppPermission.ViewStudyDashboard) && {
            path: '/studies/dashboard',
            label: 'لوحة مؤشرات الدراسات',
            icon: 'chart',
          },
          canAny(STUDY_DOCUMENTS_VIEW) && {
            path: '/studies/documents',
            label: 'مستندات الدراسة',
            icon: 'docText',
          },
          can(AppPermission.ViewStudyProjects) && {
            path: '/studies/projects',
            label: 'مشاريع الدراسات',
            icon: 'folderChart',
          },
          can(AppPermission.UpdateStudyTaskProgress) && {
            path: '/studies/my-tasks',
            label: 'مهامي في الدراسات',
            icon: 'checklist',
          },
          can(AppPermission.ArchiveStudyProjectDrawings) && {
            path: '/studies/archive',
            label: 'الطباعة والأرشفة',
            icon: 'printer',
          },
          canAny(STUDY_SIGN) && {
            path: '/studies/approvals',
            label: 'بانتظار توقيعي',
            icon: 'pencil',
          },
          canAny(MANAGE_STUDY_LOOKUPS) && {
            path: '/studies/settings',
            label: 'إعدادات الدراسات',
            icon: 'gear',
          },
        ].filter(Boolean) as NavItem[],
      },
      {
        id: 'supervision',
        title: 'الإشراف الهندسي',
        icon: 'cone',
        items: [
          canAny(SUPERVISION_SIGN) && {
            path: '/supervision/approvals',
            label: 'بانتظار توقيعي',
            icon: 'pencil',
            badge: this.signingQueue.count(),
          },
          canAny(SUPERVISION_MONITORING_PAGE) && {
            path: '/supervision/monitoring',
            label: 'متابعة التعاقد',
            icon: 'chart',
          },
          canAny(SUPERVISION_PROJECTS_PAGE) && {
            path: '/supervision/projects',
            label: 'مشاريع الإشراف',
            icon: 'hammer',
          },
          can(AppPermission.ViewSupervisionTenders) && {
            path: '/supervision/tenders',
            label: 'التعاقد',
            icon: 'mail',
          },
          canAny(SUPERVISION_CONTRACTS_PAGE) && {
            path: '/supervision/contracts',
            label: 'العقود والكفالات',
            icon: 'docText',
          },
          canAny(SUPERVISION_VISITS_VIEW) && {
            path: '/supervision/visits',
            label: 'الزيارات الميدانية',
            icon: 'pin',
          },
          canAny(SUPERVISION_DOCUMENTS_VIEW) && {
            path: '/supervision/documents',
            label: 'وثائق الإشراف',
            icon: 'folder',
          },
          canAny(SUPERVISION_ACCEPTANCES_PAGE) && {
            path: '/supervision/acceptances',
            label: 'الاستلام',
            icon: 'clipboard',
          },
          can(AppPermission.ViewSupervisionContractors) && {
            path: '/supervision/contractors',
            label: 'المقاولون',
            icon: 'users',
          },
          canAny(SUPERVISION_SETTINGS_PAGE) && {
            path: '/supervision/settings',
            label: 'إعدادات الإشراف',
            icon: 'gear',
          },
        ].filter(Boolean) as NavItem[],
      },
      {
        id: 'maintenance',
        title: 'الصيانة',
        icon: 'toolbox',
        items: [
          can(AppPermission.ViewMaintenanceRequests) && {
            path: '/maintenance/requests',
            label: 'طلبات الصيانة',
            icon: 'wrench',
          },
          can(AppPermission.ViewMaintenanceDevices) && {
            path: '/maintenance/devices',
            label: 'أجهزة الصيانة',
            icon: 'device',
          },
          can(AppPermission.ViewSpareParts) && {
            path: '/maintenance/parts',
            label: 'قطع الغيار',
            icon: 'box',
            exact: true,
          },
          can(AppPermission.ViewSparePartReports) && {
            path: '/maintenance/parts/report',
            label: 'تقارير قطع الغيار',
            icon: 'chart',
          },
          can(AppPermission.ViewMyMaintenanceRequests) && {
            path: '/maintenance/mine',
            label: 'أجهزتي في الصيانة',
            icon: 'user',
          },
          can(AppPermission.ViewMaintenanceTasks) && {
            path: '/maintenance/tasks',
            label: 'مهام الصيانة',
            icon: 'clipboard',
          },
          can(AppPermission.ViewMaintenanceStats) && {
            path: '/maintenance/stats',
            label: 'إحصائيات الصيانة',
            icon: 'chart',
          },
          canAny(MANAGE_MAINTENANCE_LOOKUPS) && {
            path: '/maintenance/settings',
            label: 'إعدادات الصيانة',
            icon: 'gear',
          },
        ].filter(Boolean) as NavItem[],
      },
      {
        id: 'sites',
        title: 'الخريطة والمواقع',
        icon: 'placeGround',
        items: [
          canAny(SITE_ACCESS) && { path: '/devices/sites', label: 'المواقع', icon: 'map' },
          canAny(MAP_LAYER_ACCESS) && {
            path: '/map-layers',
            label: 'طبقات الفروع',
            icon: 'layers',
          },
        ].filter(Boolean) as NavItem[],
      },
      {
        id: 'devices',
        title: 'توثيق الأجهزة',
        icon: 'serverRack',
        items: canAny(DEVICE_ACCESS)
          ? [
              { path: '/devices/installations', label: 'التركيبات', icon: 'device' },
              { path: '/devices/catalog', label: 'الأجهزة', icon: 'box' },
            ]
          : [],
      },
      {
        id: 'reports',
        title: 'التقارير',
        icon: 'folderChart',
        items: [
          canAny(REPORT_ACCESS) && {
            path: '/reports',
            label: 'مركز التقارير',
            icon: 'docText',
            exact: true,
          },
          can(AppPermission.ViewReportLog) && {
            path: '/reports/log',
            label: 'سجل سحب التقارير',
            icon: 'clock',
          },
        ].filter(Boolean) as NavItem[],
      },
      {
        id: 'admin',
        title: 'الإدارة',
        icon: 'orgChart',
        items: [
          can(AppPermission.ViewBranches) && {
            path: '/branches',
            label: 'الفروع',
            icon: 'landmark',
          },
          canAny(MANAGE_DEPARTMENTS) && {
            path: '/departments',
            label: 'الأقسام',
            icon: 'building',
          },
          can(AppPermission.ViewOffices) && { path: '/offices', label: 'المكاتب', icon: 'door' },
          can(AppPermission.ViewUsers) && { path: '/users', label: 'الموظفون', icon: 'users' },
          can(AppPermission.ViewRoles) && { path: '/roles', label: 'الأدوار', icon: 'shield' },
          // كانت في قسم «إعدادات النظام» وحدها، ونُقلت إلى «الإدارة» (طلب المستخدم 2026-12-03)
          can(AppPermission.ViewWelcomeMessages) && {
            path: '/settings/welcome-messages',
            label: 'رسائل الدوام',
            icon: 'sparkles',
          },
          can(AppPermission.ViewWorkdaySettings) && {
            path: '/settings/workday',
            label: 'الدوام ومواقيت الصلاة',
            icon: 'mosque',
          },
        ].filter(Boolean) as NavItem[],
      },
    ];
    return all.filter((section) => section.items.length);
  });

  /** شاشة ضيقة: الروابط شبكة أزرار بعناوين أقسامها، مغلقة حتى زر «القائمة» (حالة الفتح لا تُحفظ) */
  readonly compact = signal(false);
  readonly menuOpen = signal(false);

  private watchCompact() {
    if (typeof matchMedia !== 'function') return;
    const query = matchMedia(COMPACT_QUERY);
    const apply = () => {
      this.compact.set(query.matches);
      if (!query.matches) this.menuOpen.set(false);
    };
    apply();
    query.addEventListener('change', apply);
    inject(DestroyRef).onDestroy(() => query.removeEventListener('change', apply));
  }

  /** Esc يغلق القائمة (ما لم تكن نافذة مفتوحة فوقها — Esc لها) */
  closeMenu() {
    if (this.menuOpen() && !hasOpenModal()) this.menuOpen.set(false);
  }

  /**
   * حالة السايدبار المحفوظة: مطوي (أيقونات فقط) + القسم المفتوح (openSection).
   * قسم واحد مفتوح في كل مرة في الوضعين: فتح قسم يغلق غيره، والضغط على المفتوح يغلقه، ويبقى آخر قسم فُتح مفتوحاً
   * (الوضع المطوي بقرار 2026-10-13، والموسّع مثله بقرار 2026-11-15). القسم الأول بلا عنوان فتظهر صفحاته دائماً.
   */
  readonly collapsed = signal(false);
  readonly openSection = signal<string | null>(null);

  /** ما ينتظر المستخدم في صفحات القسم: يظهر على عنوانه وهو مغلق */
  badge(section: NavSection) {
    return section.items.reduce((sum, item) => sum + (item.badge ?? 0), 0);
  }

  isOpen(section: NavSection) {
    return !section.title || this.openSection() === section.id;
  }

  /** روابط القسم مطوية: كل قسم بعنوان إلا القسم المفتوح، ولا شيء يُطوى على الشاشة الصغيرة */
  groupClosed(section: NavSection) {
    return !this.compact() && !this.isOpen(section);
  }

  toggleSection(section: NavSection) {
    this.openSection.update((id) => (id === section.id ? null : section.id));
    this.saveSidebar();
    this.followIndicator();
  }

  /** قسم مغلق يحتوي الصفحة الحالية — تظهر نقطة بجانب عنوانه */
  hasActive(section: NavSection) {
    const url = this.url().split('?')[0];
    return section.items.some((i) =>
      i.exact ? url === i.path : url === i.path || url.startsWith(i.path + '/'),
    );
  }

  /**
   * الطي: تتلاشى الأسماء أولاً (collapsing) ثم يضيق السايدبار؛ التوسيع: يتسع ثم تظهر الأسماء بالتتابع (expanding).
   * مع «تقليل الحركة» في النظام يتغيّر فوراً.
   */
  readonly motion = signal<'' | 'collapsing' | 'settling' | 'expanding'>('');
  private motionTimer?: ReturnType<typeof setTimeout>;

  toggleSidebar() {
    clearTimeout(this.motionTimer);
    const collapse = !this.collapsed();
    if (collapse && !reducedMotion()) {
      this.motion.set('collapsing');
      this.motionTimer = setTimeout(() => {
        // التبديل إلى الأيقونات: يظهر العمود الجديد بتلاشٍ واحد بلا طيّ الأقسام أثناءه
        this.collapsed.set(true);
        this.motion.set('settling');
        this.saveSidebar();
        this.followIndicator(700);
        this.motionTimer = setTimeout(() => this.motion.set(''), 450);
      }, 140);
      return;
    }
    this.collapsed.set(collapse);
    this.motion.set(collapse || reducedMotion() ? '' : 'expanding');
    if (!collapse) this.motionTimer = setTimeout(() => this.motion.set(''), 800);
    this.saveSidebar();
    this.followIndicator();
  }

  /** مؤشر الصفحة الحالية: خلفية واحدة تنزلق إلى الرابط النشط (تختفي إن كان رابطه داخل قسم مطوي) */
  private navRef = viewChild<ElementRef<HTMLElement>>('navEl');
  private indicatorRef = viewChild<ElementRef<HTMLElement>>('indicator');
  private followUntil = 0;
  private following = false;

  placeIndicator(animate: boolean) {
    const nav = this.navRef()?.nativeElement,
      indicator = this.indicatorRef()?.nativeElement;
    if (!nav || !indicator) return;
    const link = nav.querySelector<HTMLElement>('a.active');
    const box = link?.getBoundingClientRect();
    if (!link || !box?.height || this.compact() || link.closest('.nav-group.closed')) {
      indicator.style.opacity = '0';
      return;
    }
    const origin = nav.getBoundingClientRect();
    indicator.style.transition = animate && !reducedMotion() ? '' : 'none';
    indicator.style.width = box.width + 'px';
    indicator.style.height = box.height + 'px';
    indicator.style.transform = `translate(${box.left - origin.left}px, ${box.top - origin.top}px)`;
    indicator.style.opacity = '1';
  }

  /** أثناء طي/فتح قسم أو السايدبار تتحرك الروابط: المؤشر يلحق بها إطاراً بإطار */
  private followIndicator(ms = 550) {
    this.followUntil = performance.now() + ms;
    if (this.following || typeof requestAnimationFrame !== 'function') return;
    this.following = true;
    const step = () => {
      this.placeIndicator(false);
      if (performance.now() < this.followUntil) requestAnimationFrame(step);
      else this.following = false;
    };
    requestAnimationFrame(step);
  }

  /** المحفوظ باسم rail (اسمه منذ كان للوضع المطوي وحده). بلا قسم محفوظ في الوضع الموسّع: يُفتح قسم الصفحة الحالية */
  private loadSidebar() {
    const saved = readJson(SIDEBAR_KEY) as { collapsed?: unknown; rail?: unknown } | null;
    this.collapsed.set(saved?.collapsed === true);
    this.openSection.set(typeof saved?.rail === 'string' ? saved.rail : null);
    if (!this.collapsed() && this.openSection() === null) {
      this.openSection.set(this.sections().find((s) => s.title && this.hasActive(s))?.id ?? null);
    }
  }

  private saveSidebar() {
    writeJson(SIDEBAR_KEY, { collapsed: this.collapsed(), rail: this.openSection() });
  }

  logout() {
    this.auth.logout();
  }
}
