import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { NotificationService, notificationRoute } from '@core/services/notification.service';
import { AuthService } from '@core/services/auth.service';
import { AppNotification } from '@core/models/notification.models';
import { storePageSize, storedPageSize } from '@core/utils/pagination';
import { Pager } from '@shared/ui/pager';
import { Icon, IconName } from '@shared/ui/icon';
import { Alert } from '@shared/ui/alert';
import { latestRequest, trackRequest } from '@shared/ui/track-request';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { ago, dayLabel } from '../../utils/notification-time';

type Tone = 'green' | 'blue' | 'orange' | 'purple' | 'red';
interface Kind {
  icon: IconName;
  tone: Tone;
}

/** إشعارات الإشراف الهندسي: ما يستدعي عملاً متأخراً بالأحمر، وما يقترب موعده بالبرتقالي */
const SUPERVISION_KINDS: Record<string, Kind> = {
  SupervisionStudyReady: { icon: 'folderChart', tone: 'green' },
  SupervisionProjectAssigned: { icon: 'briefcase', tone: 'blue' },
  SupervisionGuaranteeExpiring: { icon: 'shield', tone: 'orange' },
  SupervisionProjectStale: { icon: 'hourglass', tone: 'orange' },
  SupervisionVisitAssigned: { icon: 'mappin', tone: 'blue' },
  SupervisionVisitResultsDue: { icon: 'alarm', tone: 'red' },
  SupervisionNextVisitDue: { icon: 'calendar', tone: 'orange' },
  SupervisionFindingsOverdue: { icon: 'warning', tone: 'red' },
  SupervisionContractTime: { icon: 'timer', tone: 'orange' },
  SupervisionQuantitiesConsumed: { icon: 'chart', tone: 'orange' },
  SupervisionContractMilestone: { icon: 'cone', tone: 'green' },
  SupervisionApprovalRequested: { icon: 'pencil', tone: 'orange' },
  SupervisionDocumentDecided: { icon: 'docText', tone: 'blue' },
  SupervisionNextStep: { icon: 'forward', tone: 'blue' },
  SupervisionWarrantyEnding: { icon: 'shield', tone: 'orange' },
  SupervisionTenderStep: { icon: 'forward', tone: 'blue' },
  SupervisionTenderAlert: { icon: 'hourglass', tone: 'orange' },
  SupervisionContractStep: { icon: 'timer', tone: 'orange' },
  SupervisionContractorWarning: { icon: 'warning', tone: 'orange' },
};

/** أيقونة ولون الإشعار حسب نوعه */
function kindOf(type: string): Kind {
  if (type.startsWith('Vacation'))
    return {
      icon: 'beach',
      tone: type.includes('Rejected') || type === 'VacationCancelled' ? 'red' : 'green',
    };
  if (type.startsWith('ToDo'))
    return { icon: 'note', tone: type.includes('Overdue') ? 'red' : 'purple' };
  if (type === 'TaskOverdue') return { icon: 'alarm', tone: 'red' };
  if (type === 'TaskDueSoon') return { icon: 'hourglass', tone: 'orange' };
  if (type === 'StudyApprovalRequested') return { icon: 'pencil', tone: 'orange' };
  if (type === 'StudyNextStepReady') return { icon: 'forward', tone: 'green' };
  if (type === 'StudyTaskAssigned') return { icon: 'clipboard', tone: 'blue' };
  if (type === 'StudyProjectReactivated') return { icon: 'undo', tone: 'green' };
  // 2026-12-09: قسمك مشارك في مشروع (عيّن فريقك)، ومرحلة جديدة لقسمك (قسّمها مهاماً)
  if (type === 'StudyProjectDepartmentAdded') return { icon: 'users', tone: 'purple' };
  if (type === 'StudyStageAssigned') return { icon: 'layers', tone: 'orange' };
  // 2026-12-15: محطة في مشروع تتابعه (FollowStudyProjects)، تمييزاً لها عن «بانتظار توقيعك»
  if (type === 'StudyProjectProgress') return { icon: 'folderChart', tone: 'purple' };
  if (type.startsWith('Study')) return { icon: 'docText', tone: 'blue' };
  if (type.startsWith('Supervision'))
    return SUPERVISION_KINDS[type] ?? { icon: 'cone', tone: 'blue' };
  if (type.startsWith('Task')) return { icon: 'clipboard', tone: 'blue' };
  if (type === 'LoginLocked') return { icon: 'lock', tone: 'red' };
  if (type === 'SparePartLowStock') return { icon: 'box', tone: 'orange' };
  if (type.startsWith('Maintenance')) return { icon: 'wrench', tone: 'orange' };
  return { icon: 'bell', tone: 'blue' };
}

/**
 * مركز الإشعارات: رأس بأيقونة وحبّة غير المقروء، حبّات «الكل / غير المقروءة»، وبطاقات مجمّعة باليوم
 * (أيقونة ملوّنة حسب النوع، النص بمحاذاة بداية السطر، نقطة وتظليل لغير المقروء، ووقت نسبي).
 * التقسيم من الخادم (Notifications/Page)، والإشعار اللحظي يُضاف أعلى الصفحة الأولى.
 */
@Component({
  selector: 'app-notifications-page',
  imports: [Alert, DatePipe, UtcPipe, Pager, Icon],
  styleUrls: ['../../../../shared/styles/page-base.scss', './notifications-page.scss'],
  templateUrl: './notifications-page.html',
})
export class NotificationsPage {
  /** تحميل الصفحة: كل تحميل يلغي السابق (لا يستبدل ردٌّ متأخر النتيجةَ الأحدث) */
  private latest = latestRequest();
  private service = inject(NotificationService);
  private auth = inject(AuthService);
  private router = inject(Router);

  items = signal<AppNotification[]>([]);
  unreadOnly = signal(false);
  page = signal(1);
  size = signal(storedPageSize(10, [10, 25, 50]));
  total = signal(0);
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  unread = computed(() => this.service.unreadCount());
  desktopPermission = signal(this.service.desktopPermission());

  kind = (n: AppNotification) => kindOf(n.type);
  ago = ago;

  /** التجميع داخل الصفحة الحالية: اليوم / أمس / أقدم */
  groups = computed(() => {
    const map = new Map<string, AppNotification[]>();
    for (const n of this.items()) {
      const key = dayLabel(n.createdAt);
      map.set(key, [...(map.get(key) ?? []), n]);
    }
    return [...map].map(([title, items]) => ({ title, items }));
  });

  constructor() {
    this.load();
    // الإشعار اللحظي يُضاف أعلى الصفحة الأولى (بغير الإخلال بالعدد المعروض)، وفي غيرها يُحدَّث العدد فقط
    this.service.incoming$.pipe(takeUntilDestroyed()).subscribe((n) => {
      if (this.items().some((x) => x.id === n.id)) return;
      this.total.update((t) => t + 1);
      if (this.page() === 1) this.items.update((list) => [n, ...list].slice(0, this.size()));
    });
  }

  enableDesktop() {
    this.service.requestDesktopPermission().then((p) => this.desktopPermission.set(p));
  }

  setFilter(unreadOnly: boolean) {
    this.unreadOnly.set(unreadOnly);
    this.page.set(1);
    this.load();
  }
  goTo(page: number) {
    this.page.set(page);
    this.load();
  }
  setSize(size: number) {
    this.size.set(size);
    storePageSize(size);
    this.page.set(1);
    this.load();
  }

  load() {
    this.service.refreshCount().subscribe({ error: () => {} });
    this.latest(
      this.service.page(this.unreadOnly(), this.page(), this.size()),
      this.loading,
      this.error,
      (r) => {
        // صفحة تجاوزت الأخيرة (بعد تعليم/حذف) ← نعود لآخر صفحة موجودة
        if (!r.items.length && r.totalCount > 0 && this.page() > 1) {
          this.page.set(Math.max(1, r.totalPages));
          this.load();
          return;
        }
        this.items.set(r.items);
        this.total.set(r.totalCount);
      },
    );
  }

  markRead(n: AppNotification, after?: () => void) {
    if (n.isRead) {
      after?.();
      return;
    }
    this.saving.set(true);
    this.service.markAsRead(n.id).subscribe({
      next: () => {
        this.saving.set(false);
        if (this.unreadOnly())
          this.load(); // تخرج من «غير المقروءة»: أعد تحميل الصفحة
        else
          this.items.update((list) =>
            list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)),
          );
        after?.();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(e.message);
      },
    });
  }

  markAll() {
    trackRequest(this.service.markAllAsRead(), this.saving, this.error, () => {
      this.page.set(1);
      this.load();
    });
  }

  open(n: AppNotification) {
    this.markRead(n, () =>
      this.router.navigateByUrl(
        notificationRoute(n, this.auth.canReviewVacations(), (p) => this.auth.hasPermission(p)),
      ),
    );
  }
}
