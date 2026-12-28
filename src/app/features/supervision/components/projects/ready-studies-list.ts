import { DatePipe } from '@angular/common';
import { Component, computed, inject, output, signal } from '@angular/core';
import { GOVERNORATES } from '@core/constants/governorates';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Pager } from '@shared/ui/pager';
import { SearchSelect, SelectOption } from '@shared/ui/search-select';
import { SupervisionAccess } from '../../data-access/supervision-access';
import { SupervisionProjectsService } from '../../data-access/supervision-projects.service';
import { SupervisionReadyStudy } from '../../data-access/supervision.models';
import { PagedList } from '../../utils/paged-list';

/** الدراسات المسلَّمة التي لم يُفتح لها مشروع إشراف. يُفتح المشروع عند وصول رقم أمر التنفيذ وتاريخه. */
@Component({
  selector: 'app-ready-studies-list',
  imports: [DatePipe, Alert, EmptyState, Pager, SearchSelect, SelectOption],
  template: `
    <div class="filters"><div class="filters-row">
      <input autocomplete="off" #q class="search" type="search" dir="auto" placeholder="كود الدراسة أو اسمها أو جهتها…" aria-label="بحث"
             [value]="search()" (input)="search.set(q.value)">
      <app-select [value]="governorate()" #g (change)="governorate.set(g.value)" aria-label="المحافظة">
        <option value="">كل المحافظات</option>
        @for (x of governorates; track x.code) { <option [value]="x.code">{{ x.name }}</option> }
      </app-select>
    </div></div>

    <app-alert [message]="list.error()" retryLabel="إعادة المحاولة" (retry)="list.load()" />

    <section class="panel">
      @if (list.loading() && !list.rows().length) { <app-empty-state>جارٍ التحميل…</app-empty-state> }
      @else if (!list.rows().length && !list.error()) {
        <app-empty-state><h3>{{ hasFilter() ? 'لا نتائج مطابقة' : 'لا دراسات تنتظر أمر تنفيذ' }}</h3>
          <p>{{ hasFilter() ? 'جرّب تعديل البحث أو المحافظة.' : 'تظهر الدراسة هنا حين يسلّمها فرع الدراسات.' }}</p></app-empty-state>
      } @else if (list.rows().length) {
        <div class="table-wrap"><table>
          <thead><tr><th>الدراسة</th><th>الجهة المالكة</th><th>المكان</th><th>سُلّمت</th><th>منسقها</th>@if (can().createProject) { <th class="actions-th"></th> }</tr></thead>
          <tbody>
            @for (s of list.rows(); track s.studyProjectId) {
              <tr>
                <td><span class="number mono">{{ s.code }}</span> <span class="sub">الإصدار V{{ s.version }}، {{ s.studyBranchName }}</span>
                  <span class="cell-strong wrap block">{{ s.name }}</span><span class="sub">{{ s.workTypeName }}</span></td>
                <td class="wrap">{{ s.ownerName }}@if (s.subOwnerName) { <span class="sub">{{ s.subOwnerName }}</span> }</td>
                <td>{{ s.governorateName }}<span class="sub">{{ s.siteName || s.cityOrVillage || s.area || 'بلا موقع' }}</span></td>
                <td class="nowrap">{{ s.deliveredAt ? (s.deliveredAt | date:'yyyy/MM/dd') : '—' }}</td>
                <td>{{ s.coordinatorName || '—' }}</td>
                @if (can().createProject) { <td><button type="button" class="btn btn-sm" (click)="opened.emit(s)">فتح مشروع إشراف</button></td> }
              </tr>
            }
          </tbody>
        </table></div>
        <app-pager [sizes]="[]" [page]="list.page()" [pageSize]="list.pageSize" [total]="list.total()" [disabled]="list.loading()" (pageChange)="list.goTo($event)" />
      }
    </section>`,
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  styles: [`:host { display: grid; gap: 20px; }`],
})
export class ReadyStudiesList {
  private service = inject(SupervisionProjectsService);
  can = inject(SupervisionAccess).can;
  governorates = GOVERNORATES;
  opened = output<SupervisionReadyStudy>();

  search = signal('');
  governorate = signal('');
  hasFilter = computed(() => !!(this.search().trim() || this.governorate()));
  list = new PagedList<SupervisionReadyStudy>({
    filter: () => ({
      search: this.search().trim() || null,
      governorateCode: this.governorate() || null,
    }),
    fetch: (q) => this.service.readyStudies(q),
    // التسليم وإعادة الفتح يجريان في الدراسات
    topics: ['supervision', 'studies'],
  });
}
