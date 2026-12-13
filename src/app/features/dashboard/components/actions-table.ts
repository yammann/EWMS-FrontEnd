import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
import { DashboardAction } from '../data-access/dashboard.models';

/** جدول "آخر الإجراءات" على طلبات الإجازة */
@Component({
  selector: 'app-actions-table',
  imports: [CommonModule],
  template: `
    @if (actions().length) {
      <div class="table-wrap"><table class="compact">
        <thead><tr><th>الموظف</th>@if (showDepartment()) { <th>القسم</th> }<th>الإجراء</th><th>التاريخ</th></tr></thead>
        <tbody>
          @for (a of actions(); track a.vacationId) {
            <tr>
              <td><strong class="cell-strong">{{ a.employeeName }}</strong></td>
              @if (showDepartment()) { <td>{{ a.departmentName }}</td> }
              <td>
                <span class="status-badge {{ badgeClass(a.actionType) }}"><span class="status-badge-dot"></span>{{ a.action }}</span>
                @if (a.byName) { <small>بواسطة {{ a.byName }}</small> }
              </td>
              <td class="nowrap">{{ a.date | date:'yyyy/MM/dd' }}</td>
            </tr>
          }
        </tbody>
      </table></div>
    } @else {
      <p class="empty-inline">لا توجد إجراءات بعد</p>
    }`,
  styleUrl: '../styles/dashboard-table.scss',
})
export class ActionsTable {
  actions = input.required<DashboardAction[]>();
  showDepartment = input(true);

  badgeClass(type: string) {
    switch (type) {
      case 'Approved':
        return 'status-active';
      case 'Forwarded':
        return 'status-completed';
      case 'Rejected':
        return 'status-rejected';
      case 'Cancelled':
        return 'status-draft';
      default:
        return 'status-pending';
    }
  }
}
