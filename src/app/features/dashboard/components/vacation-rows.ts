import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
import { DashboardVacationRow } from '../data-access/dashboard.models';

/** جدول إجازات مختصر (بانتظار القرار / في إجازة الآن وقريباً / آخر طلباتي) */
@Component({
  selector: 'app-vacation-rows',
  imports: [CommonModule],
  templateUrl: './vacation-rows.html',
  styleUrl: '../styles/dashboard-table.scss',
})
export class VacationRows {
  rows = input.required<DashboardVacationRow[]>();
  emptyText = input('لا توجد بيانات');
  showEmployee = input(true);
  showDepartment = input(false);
  showOffice = input(false);
  showStatus = input(false);

  isNow(v: DashboardVacationRow) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return v.status === 'Approved' && new Date(v.startVac) <= today && new Date(v.endVac) >= today;
  }
}
