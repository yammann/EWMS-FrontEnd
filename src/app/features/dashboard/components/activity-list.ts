import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';
import { DashboardActivity } from '../data-access/dashboard.models';
import { Icon, iconFor } from '@shared/ui/icon';

/** آخر الإجراءات العامة (انضمام الموظفين) */
@Component({
  selector: 'app-activity-list',
  imports: [CommonModule, Icon],
  template: `
    @if (items().length) {
      <ol class="activity">
        @for (a of items(); track $index) {
          <li>
            <span class="a-icon" aria-hidden="true"><app-icon [name]="iconFor(a.icon, 'info')" /></span>
            <span class="a-text">{{ a.text }}@if (a.scope) { <small>{{ a.scope }}</small> }</span>
            <time class="a-date" [attr.datetime]="a.date">{{ a.date | date:'yyyy/MM/dd' }}</time>
          </li>
        }
      </ol>
    } @else {
      <p class="empty-inline">لا توجد إجراءات بعد</p>
    }`,
  styles: [
    `
    .activity { list-style: none; margin: 0; padding: 0; display: grid; }
    .activity li { display: grid; grid-template-columns: 36px 1fr auto; align-items: center; gap: 12px; padding: 11px 4px; border-bottom: 1px solid var(--ink-100); }
    .activity li:last-child { border-bottom: 0; }
    .a-icon { width: 36px; height: 36px; border-radius: var(--radius-md); display: grid; place-items: center; background: var(--ink-50); color: var(--ink-700); }
    .a-icon app-icon { width: 18px; height: 18px; }
    .a-text { font-size: var(--text-base); color: var(--ink-800); line-height: 1.6; }
    .a-text small { display: block; font-size: var(--text-xs); color: var(--ink-400); }
    .a-date { font-size: var(--text-sm); color: var(--ink-500); white-space: nowrap; font-variant-numeric: tabular-nums; }
    .empty-inline { margin: 0; padding: 18px; text-align: center; color: var(--ink-400); font-size: var(--text-base); border: 1px dashed var(--border-strong); border-radius: var(--radius-lg); }
  `,
  ],
})
export class ActivityList {
  iconFor = iconFor;
  items = input.required<DashboardActivity[]>();
}
