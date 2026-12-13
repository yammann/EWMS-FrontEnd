import { DashboardFrame } from '../../components/dashboard-frame';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardService } from '../../data-access/dashboard.service';
import { AuthService } from '@core/services/auth.service';
import { AppPermission } from '@core/constants/access';
import { DepartmentDashboard } from '../../data-access/dashboard.models';
import { ActivityList } from '../../components/activity-list';
import { StatTile } from '@shared/ui/stat-tile';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { latestRequest } from '@shared/ui/track-request';
import { dashboardUnitId, refreshDashboard } from '../../utils/dashboard-refresh';

/** لوحة رئيس القسم — ويفتحها رئيس الفرع (أقسام فرعه) و SuperAdmin عبر /dashboard/department/:id */
@Component({
  selector: 'app-department-dashboard',
  imports: [DashboardFrame, EmptyState, Alert, RouterLink, StatTile, ActivityList],
  styleUrl: '../../../../shared/styles/dashboard-layout.scss',
  templateUrl: './department-dashboard.html',
})
export class DepartmentDashboardPage {
  /** تحميل الصفحة: كل تحميل يلغي السابق (لا يستبدل ردٌّ متأخر النتيجةَ الأحدث) */
  private latest = latestRequest();
  private service = inject(DashboardService);
  private auth = inject(AuthService);

  data = signal<DepartmentDashboard | null>(null);
  loading = signal(false);
  error = signal('');
  /** لوحتي أنا (الصفحة الرئيسية) وليست قسماً أتصفحه */
  isOwn = signal(true);
  private id: number | null = null;

  /** يتصفح الهيكل من مستوى المؤسسة (يبدأ مسار التنقل بالمؤسسة) */
  seesOrganization() {
    return this.auth.hasPermission(AppPermission.ViewOrganizationDashboard);
  }
  /** يتصفح القسم من لوحة فرعه (المسار يبدأ بالفرع) */
  isBranchPosition() {
    return this.auth.hasPermission(AppPermission.ViewBranchDashboard);
  }

  /** خريطة فرعه في لوحتي: لمن يملك ViewBranchMap (مدير النظام يراها في لوحة المؤسسة) */
  showMap = computed(() => this.isOwn() && this.auth.hasPermission(AppPermission.ViewBranchMap));

  constructor() {
    refreshDashboard(() => this.load());
    dashboardUnitId((id) => {
      this.id = id;
      this.isOwn.set(id === null);
      this.load();
    });
  }

  load() {
    this.latest(this.service.department(this.id), this.loading, this.error, (d) => {
      this.data.set(d);
    });
  }
}
