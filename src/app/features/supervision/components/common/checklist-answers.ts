import { Component, computed, input } from '@angular/core';
import { SupervisionChecklistAnswer } from '../../data-access/supervision.models';

/** بطاقة تحقق للقراءة: كل بند وما وُجد فيه */
@Component({
  selector: 'app-checklist-answers',
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  template: `
    <section class="panel">
      <div class="panel-heading"><div><h2>{{ heading() }}</h2><p>المتوفر {{ available() }} من {{ items().length }}.</p></div><ng-content /></div>
      <div class="table-wrap"><table>
        <thead><tr><th>البند</th><th>الحال</th><th>ملاحظة</th></tr></thead>
        <tbody>
          @for (i of items(); track i.itemId) {
            <tr><td class="wrap">{{ i.text }}</td>
              <td class="nowrap">@switch (i.isAvailable) { @case (true) { متوفر } @case (false) { <span class="late">غير متوفر</span> } @default { <span class="muted">لم يُفحص</span> } }</td>
              <td class="wrap">{{ i.note || '—' }}</td></tr>
          }
        </tbody>
      </table></div>
    </section>`,
})
export class ChecklistAnswers {
  heading = input.required<string>();
  items = input.required<readonly SupervisionChecklistAnswer[]>();
  available = computed(() => this.items().filter((i) => i.isAvailable).length);
}
