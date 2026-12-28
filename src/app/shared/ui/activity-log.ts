import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { UtcPipe } from '../pipes/format.pipes';
import { Icon, IconName } from './icon';

/** لون شارة الحدث: ok اعتماد وإنجاز، bad رفض وحذف، mute إلغاء وإغلاق */
export type ActivityTone = 'plain' | 'ok' | 'bad' | 'mute';

export interface ActivityEntry {
  id: number;
  title: string;
  /** نوع السجل والإجراء بجانب العنوان */
  tag: string;
  details: string | null;
  userName: string;
  createdAt: string;
  icon: IconName;
  tone: ActivityTone;
}

/** أسطر سجل النشاط (دراسة، مشروع إشراف…): من فعل، ومتى، والتفاصيل. الترتيب والتقسيم عند المستدعي. */
@Component({
  selector: 'app-activity-log',
  imports: [DatePipe, UtcPipe, Icon],
  template: `
    <ol class="log">
      @for (e of entries(); track e.id) {
        <li>
          <span class="dot tone-{{ e.tone }}" aria-hidden="true"><app-icon [name]="e.icon" [size]="14" /></span>
          <div class="body">
            <div class="head">
              <strong>{{ e.title }}</strong>
              <small class="tag">{{ e.tag }}</small>
            </div>
            @if (e.details) { <p class="details">{{ e.details }}</p> }
            <small class="muted">{{ e.userName }}، {{ (utc() ? (e.createdAt | utc) : e.createdAt) | date:'yyyy/MM/dd — HH:mm' }}</small>
          </div>
        </li>
      }
    </ol>
  `,
  styles: [
    `
    .log { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 2px; }
    li { display: grid; grid-template-columns: 28px minmax(0, 1fr); gap: 12px; padding: 10px 4px; border-bottom: 1px solid var(--separator); }
    li:last-child { border-bottom: 0; }
    .dot { width: 28px; height: 28px; display: grid; place-items: center; border-radius: 50%; background: var(--fill); color: var(--ink-600); }
    .dot.tone-ok { background: var(--brand-100); color: var(--brand-700); }
    .dot.tone-bad { background: var(--danger-100); color: var(--danger-700); }
    .dot.tone-mute { background: var(--fill-strong); color: var(--ink-500); }
    .body { display: grid; gap: 3px; min-width: 0; }
    .head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; }
    .tag { color: var(--ink-500); font-size: var(--text-sm); }
    .details { margin: 0; font-size: var(--text-base); color: var(--ink-700); white-space: pre-line; overflow-wrap: anywhere; }
    .muted { color: var(--ink-500); }
  `,
  ],
})
export class ActivityLog {
  entries = input.required<readonly ActivityEntry[]>();
  /** وقت الأحداث محفوظ UTC (وإلا فبتوقيت الخادم المحلي فيُعرض كما وصل) */
  utc = input(false);
}
