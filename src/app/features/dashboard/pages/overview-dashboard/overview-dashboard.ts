import { DashboardFrame } from '../../components/dashboard-frame';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardService } from '../../data-access/dashboard.service';
import { AuthService } from '@core/services/auth.service';
import { AppPermission } from '@core/constants/access';
import { OverviewDashboard } from '../../data-access/dashboard.models';
import { ActivityList } from '../../components/activity-list';
import { StatTile } from '@shared/ui/stat-tile';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { latestRequest } from '@shared/ui/track-request';
import { refreshDashboard } from '../../utils/dashboard-refresh';

/** لوحة مدير النظام: إحصائيات عامة للمؤسسة + الدخول لأي فرع (صفحات الإدارة من السايدبار) */
@Component({
  selector: 'app-overview-dashboard',
  imports: [DashboardFrame, EmptyState, Alert, RouterLink, StatTile, ActivityList],
  styleUrl: '../../../../shared/styles/dashboard-layout.scss',
  templateUrl: './overview-dashboard.html',
})
export class OverviewDashboardPage {
  /** تحميل الصفحة: كل تحميل يلغي السابق (لا يستبدل ردٌّ متأخر النتيجةَ الأحدث) */
  private latest = latestRequest();
  private service = inject(DashboardService);
  private auth = inject(AuthService);
  showMap = computed(() => this.auth.hasPermission(AppPermission.ViewBranchMap));

  data = signal<OverviewDashboard | null>(null);
  loading = signal(false);
  error = signal('');

  constructor() {
    refreshDashboard(() => this.load());
    this.load();
  }

  load() {
    this.latest(this.service.overview(), this.loading, this.error, (d) => {
      this.data.set(d);
    });
  }
}
