import { Component, inject, input } from '@angular/core';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionLookupsService } from '../../data-access/supervision-lookups.service';
import { SupervisionDocument } from '../../data-access/supervision.models';
import { AcceptanceList } from '../../utils/acceptance-list';
import { orgBranches } from '../../utils/org-branches';

/** إطار قائمة وثائق استلام: فلاترها وحالاتها الفارغة وترقيمها، والجدول بأعمدة نوعه يُمرَّر داخله */
@Component({
  selector: 'app-acceptance-list',
  imports: [Alert, EmptyState, Pager, SearchSelect, SelectOption],
  template: `
    @let s = source();
    <div class="filters">
      <div class="filters-row">
        <input autocomplete="off" #q class="search" type="search" dir="auto" placeholder="رقم الوثيقة أو الورقة أو المشروع…" aria-label="بحث" [value]="s.search()" (input)="s.search.set(q.value)">
        @if (kinds().length) {
          <app-select [value]="s.kind()" #k (change)="s.kind.set(+k.value)" aria-label="النوع">
            <option value="0">كل الأنواع</option>
            @for (x of kinds(); track x.value) { <option [value]="x.value">{{ x.name }}</option> }
          </app-select>
        }
        <app-select [value]="s.status()" #st (change)="s.status.set(+st.value)" aria-label="الحالة">
          <option value="0">كل الحالات</option>
          @for (x of statuses(); track x.value) { <option [value]="x.value">{{ x.name }}</option> }
        </app-select>
        @if (branches().length) {
          <app-select [value]="s.branchId()" #b (change)="s.branchId.set(+b.value)" aria-label="فرع الإشراف">
            <option value="0">كل الفروع</option>
            @for (x of branches(); track x.id) { <option [value]="x.id">{{ x.name }}</option> }
          </app-select>
        }
        @if (s.hasFilter()) { <button type="button" class="btn btn-ghost btn-sm" (click)="s.clear()">مسح الفلاتر</button> }
      </div>
    </div>
    <app-alert [message]="s.list.error()" retryLabel="إعادة المحاولة" (retry)="s.list.load()" />
    <section class="panel">
      @if (s.list.loading() && !s.list.rows().length) { <app-empty-state>جارٍ التحميل…</app-empty-state> }
      @else if (!s.list.rows().length && !s.list.error()) {
        <app-empty-state><h3>{{ s.hasFilter() ? 'لا نتائج مطابقة' : empty() }}</h3>
          <p>{{ s.hasFilter() ? 'جرّب تعديل البحث أو الفلاتر.' : hint() }}</p></app-empty-state>
      } @else if (s.list.rows().length) {
        <div class="table-wrap"><ng-content /></div>
        <app-pager [sizes]="[]" [page]="s.list.page()" [pageSize]="s.list.pageSize" [total]="s.list.total()" [disabled]="s.list.loading()" (pageChange)="s.list.goTo($event)" />
      }
    </section>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class AcceptanceListFrame {
  source = input.required<AcceptanceList<{ document: SupervisionDocument }>>();
  /** بلا سجلات: «لا تقارير جودة بعد» وما يُكتب فيها */
  empty = input.required<string>();
  hint = input('');
  /** أنواع التبويب إن جمع أكثر من نوع */
  kinds = input<readonly { value: number; name: string }[]>([]);

  statuses = inject(SupervisionLookupsService).enum('documentStatus');
  branches = orgBranches();
}
