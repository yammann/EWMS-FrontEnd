import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Pagination } from '@core/utils/pagination';
import { Alert } from '@shared/ui/alert';
import { EmptyState } from '@shared/ui/empty-state';
import { Modal } from '@shared/ui/modal';
import { Pager } from '@shared/ui/pager';
import { normalizeSearch } from '@shared/ui/search-select';
import { trackRequest } from '@shared/ui/track-request';
import { SupervisionBoqsService } from '../../data-access/supervision-boqs.service';
import { SupervisionBoq, SupervisionBoqItem } from '../../data-access/supervision.models';
import { QuantityPipe } from '../../utils/supervision-format';

/** اختيار بنود العقد أو طلب التعاقد من النسخة المعمول بها من جدول الكميات. المدرج أصلاً يظهر معطّلاً: البند يُدرج مرة واحدة. */
@Component({
  selector: 'app-boq-items-picker',
  imports: [Alert, EmptyState, Modal, Pager, QuantityPipe],
  styleUrls: [
    '../../../../shared/styles/page-base.scss',
    '../../../../shared/styles/data-tools.scss',
    '../../../../shared/styles/list-tools.scss',
    '../../styles/supervision.scss',
  ],
  template: `
    <app-modal size="lg" heading="بنود من جدول الكميات" [subheading]="boq() ? 'النسخة ' + boq()!.versionNumber : ''" (closed)="closed.emit()">
      <div class="modal-body form-stack">
        <app-alert [message]="error()" retryLabel="إعادة المحاولة" (retry)="load()" />
        @if (boq()) {
          <div class="filters-row">
            <input autocomplete="off" #q class="search" type="search" dir="auto" placeholder="الكود أو الوصف أو الباب…" aria-label="بحث في البنود" [value]="search()" (input)="search.set(q.value); pager.go(1)">
            <label class="inline-field"><input #r type="checkbox" [checked]="remainingOnly()" (change)="remainingOnly.set(r.checked); pager.go(1)"> ما بقي منه كمية</label>
          </div>
          <div class="table-wrap"><table>
            <thead><tr>
              <th><input type="checkbox" aria-label="اختيار كل النتائج" [checked]="allPicked()" [disabled]="!selectable().length" (change)="toggleAll()"></th>
              <th>الكود</th><th>الوصف</th><th>الوحدة</th><th>الكمية</th><th>المتبقي</th></tr></thead>
            <tbody>
              @for (i of pager.items(); track i.id) {
                <tr>
                  <td><input type="checkbox" [id]="'boq-' + i.id" [checked]="picked().has(i.id) || taken().has(i.id)" [disabled]="taken().has(i.id)" (change)="toggle(i.id)"></td>
                  <td class="mono"><label [for]="'boq-' + i.id">{{ i.code }}</label></td>
                  <td class="wrap"><label [for]="'boq-' + i.id">{{ i.description }}</label>@if (i.section) { <span class="sub">{{ i.section }}</span> }@if (taken().has(i.id)) { <span class="sub">{{ takenLabel() }}</span> }</td>
                  <td>{{ i.unit }}</td><td class="num">{{ i.quantity | quantity }}</td>
                  <td class="num" [class.late]="i.quantity < i.contractedQuantity">{{ i.quantity - i.contractedQuantity | quantity }}</td>
                </tr>
              } @empty { <tr><td colspan="6" class="muted-cell">لا بند مطابق</td></tr> }
            </tbody>
          </table></div>
          <app-pager [sizes]="[]" [page]="pager.page()" [pageSize]="pager.size()" [total]="pager.total()" (pageChange)="pager.go($event)" />
        } @else if (loading()) { <app-empty-state>جارٍ التحميل…</app-empty-state> }
      </div>
      <footer class="modal-actions">
        <button type="button" class="ghost" (click)="closed.emit()">إلغاء</button>
        <button type="button" [disabled]="!picked().size" (click)="confirm()">إضافة {{ picked().size || '' }}</button>
      </footer>
    </app-modal>`,
})
export class BoqItemsPicker {
  private service = inject(SupervisionBoqsService);

  boqId = input.required<number>();
  /** البنود المدرجة أصلاً، وأين */
  taken = input<ReadonlySet<number>>(new Set());
  takenLabel = input('في العقد');
  added = output<SupervisionBoqItem[]>();
  closed = output<void>();

  boq = signal<SupervisionBoq | null>(null);
  loading = signal(false);
  error = signal('');
  search = signal('');
  remainingOnly = signal(false);
  picked = signal<ReadonlySet<number>>(new Set());

  private found = computed(() => {
    const term = normalizeSearch(this.search());
    return (this.boq()?.items ?? []).filter(
      (i) =>
        (!this.remainingOnly() || i.quantity > i.contractedQuantity) &&
        (!term || normalizeSearch(`${i.code} ${i.description} ${i.section ?? ''}`).includes(term)),
    );
  });
  pager = new Pagination(() => this.found(), { size: 10 });
  /** «الكل» يشمل كل نتائج البحث لا الصفحة المعروضة وحدها */
  selectable = computed(() => this.found().filter((i) => !this.taken().has(i.id)));
  allPicked = computed(
    () => this.selectable().length > 0 && this.selectable().every((i) => this.picked().has(i.id)),
  );

  constructor() {
    effect(() => {
      this.boqId();
      untracked(() => this.load());
    });
  }

  load() {
    trackRequest(this.service.get(this.boqId()), this.loading, this.error, (b) => this.boq.set(b));
  }

  toggle(id: number) {
    this.picked.update((set) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  toggleAll() {
    const all = this.allPicked();
    this.picked.update((set) => {
      const next = new Set(set);
      for (const { id } of this.selectable())
        if (all) next.delete(id);
        else next.add(id);
      return next;
    });
  }

  confirm() {
    const picked = this.picked();
    this.added.emit((this.boq()?.items ?? []).filter((i) => picked.has(i.id)));
  }
}
