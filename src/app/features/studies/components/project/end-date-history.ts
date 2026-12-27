import { DatePipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { dayText } from '@core/utils/format';
import { UtcPipe } from '@shared/pipes/format.pipes';
import { StudyEndDateChange } from '../../data-access/studies.models';

/** «تعديلات المدة»: كل تغيير في تاريخ نهاية المشروع أو مراحله أو مهامه بسببه، الأحدث أولاً كما يرسلها الخادم (للقراءة) */
@Component({
  selector: 'app-study-end-date-history',
  imports: [DatePipe, UtcPipe],
  template: `
    <section class="panel">
      <div class="panel-heading"><div>
        <h2>تعديلات المدة <span class="count">({{ changes().length }})</span></h2>
        <p>تغييرات تواريخ النهاية في المشروع ومراحله ومهامه بأسبابها، الأحدث أولاً.</p>
      </div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>البند</th><th>النهاية السابقة ← الجديدة</th><th>السبب</th><th>عدّلها</th></tr></thead>
        <tbody>
          @for (c of changes(); track c.id) {
            <tr>
              <td><span class="cell-strong">{{ c.title }}</span><small>{{ c.entityTypeName }}</small></td>
              <td>{{ fmt(c.oldEndDate) }} ← {{ fmt(c.newEndDate) }}</td>
              <td class="reason">{{ c.reason }}</td>
              <td>{{ c.changedByName }}<small>{{ c.changedAt | utc | date:'yyyy/MM/dd HH:mm' }}</small></td>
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
export class StudyEndDateHistory {
  changes = input.required<readonly StudyEndDateChange[]>();
  fmt = dayText;
}
