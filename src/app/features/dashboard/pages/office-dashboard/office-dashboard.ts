import { CommonModule } from '@angular/common';
import { DashboardFrame } from '../../components/dashboard-frame';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardService } from '../../data-access/dashboard.service';
import { AuthService } from '@core/services/auth.service';
import { AppPermission } from '@core/constants/access';
import { OfficeDashboard } from '../../data-access/dashboard.models';
import { roleLabel } from '@core/utils/roles';
import { ActivityList } from '../../components/activity-list';
import { StatTile } from '@shared/ui/stat-tile';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { latestRequest } from '@shared/ui/track-request';
import { dashboardUnitId, refreshDashboard } from '../../utils/dashboard-refresh';

/** لوحة رئيس المكتب */
@Component({
  selector: 'app-office-dashboard',
  imports: [DashboardFrame, EmptyState, Alert, CommonModule, RouterLink, StatTile, ActivityList],
  styleUrl: '../../../../shared/styles/dashboard-layout.scss',
  templateUrl: './office-dashboard.html',
})
export class OfficeDashboardPage {
  /** تحميل الصفحة: كل تحميل يلغي السابق (لا يستبدل ردٌّ متأخر النتيجةَ الأحدث) */
  private latest = latestRequest();
  private service = inject(DashboardService);
  private auth = inject(AuthService);

  data = signal<OfficeDashboard | null>(null);
  loading = signal(false);
  error = signal('');
  isOwn = signal(true);
  label = roleLabel;
  private id: number | null = null;

  /** يتصفح الهيكل من مستوى المؤسسة (يبدأ مسار التنقل بالمؤسسة) */
  seesOrganization() {
    return this.auth.hasPermission(AppPermission.ViewOrganizationDashboard);
  }
  /** من أي لوحة وصل للمكتب (يحدد بداية المسار): لوحة الفرع أو لوحة القسم */
  isBranchPosition() {
    return this.auth.hasPermission(AppPermission.ViewBranchDashboard);
  }
  isDepartmentPosition() {
    return this.auth.hasPermission(AppPermission.ViewDepartmentDashboard);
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
    this.latest(this.service.office(this.id), this.loading, this.error, (d) => {
      this.data.set(d);
    });
  }
}
