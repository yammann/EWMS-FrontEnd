import { Component, computed, input } from '@angular/core';
import { MaintenanceCount } from '../../data-access/maintenance.models';

/** أعمدة أفقية لعدد الطلبات — بلون الحالة إن وُجد، وإلا بلون الهوية */
@Component({
  selector: 'app-maint-bars',
  template: `
    @if (items().length) {
      <ul class="bars" role="list">
        @for (item of shown(); track item.id) {
          <li [attr.title]="item.name + ': ' + item.count">
            <span class="label">{{ item.name }}</span>
            <span class="track" aria-hidden="true"><span class="fill" [style.width.%]="100 * item.count / max()" [style.background]="item.color || null"></span></span>
            <span class="value">{{ item.count }}<small>{{ percent(item) }}%</small></span>
          </li>
        }
      </ul>
      @if (items().length > limit()) { <p class="more">و{{ items().length - limit() }} أخرى بأعداد أقل</p> }
    } @else { <p class="none">لا توجد بيانات</p> }`,
  styleUrl: './maint-bars.scss',
})
export class MaintBars {
  items = input.required<MaintenanceCount[]>();
  limit = input(8);
  shown = computed(() => this.items().slice(0, this.limit()));
  max = computed(() => Math.max(1, ...this.items().map((i) => i.count)));
  private sum = computed(() => this.items().reduce((total, i) => total + i.count, 0) || 1);
  percent(item: MaintenanceCount) {
    return Math.round((100 * item.count) / this.sum());
  }
}
