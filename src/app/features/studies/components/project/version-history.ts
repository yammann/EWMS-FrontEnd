import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayText } from '@core/utils/format';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { StudyProject } from '../../data-access/studies.models';

/** «إصدارات المشروع»: كل إعادة فتح بعد التسليم بسببها ومن أعادها ونهاية الإصدار الذي سبقها، ومتى اكتمل إصدارها (للقراءة) */
@Component({
  selector: 'app-study-version-history',
  imports: [DatePipe, RouterLink, UtcPipe],
  template: `
    @let p = project();
    <section class="panel">
      <div class="panel-heading"><div>
        <h2>إصدارات المشروع <span class="count">({{ (p.versionHistory?.length ?? 0) + 1 }})</span></h2>
        <p>الجدول الزمني والطباعة والأرشفة والتسليم من الإصدار الأول، ولا تُعاد في ما بعده.</p>
      </div>
      <a class="btn btn-ghost btn-sm" [routerLink]="['/studies/projects', p.id, 'handover']">تسليم الإصدار الأول</a></div>
      <div class="table-wrap"><table>
        <thead><tr><th>الإصدار</th><th>سبب إعادة الفتح</th><th>أعاد فتحه</th><th>نهاية الإصدار السابق</th><th>اكتمل</th></tr></thead>
        <tbody>
          @for (r of p.versionHistory ?? []; track r.version) {
            <tr>
              <td class="mono cell-strong">{{ r.versionLabel }}</td>
              <td class="reason">{{ r.reason }}</td>
              <td>{{ r.reopenedByName }}<small>{{ r.reopenedAt | utc | date:'yyyy/MM/dd HH:mm' }}</small></td>
              <td>{{ fmt(r.previousActualEndDate) }}<small>المخططة {{ fmt(r.previousPlannedEndDate) }}</small></td>
              <td>@if (r.completedAt) { {{ r.completedAt | utc | date:'yyyy/MM/dd' }} } @else { — }</td>
            </tr>
          }
        </tbody>
      </table></div>
    </section>`,
  styles: [
    `
    :host { display: block; min-width: 0; }
    td small { display: block; color: var(--ink-500); font-size: var(--text-sm); }
    .reason { white-space: pre-line; overflow-wrap: anywhere; }
    .count { font-weight: 400; color: var(--ink-500); font-size: var(--text-md); }
  `,
  ],
})
export class StudyVersionHistory {
  project = input.required<StudyProject>();
  fmt = dayText;
}
