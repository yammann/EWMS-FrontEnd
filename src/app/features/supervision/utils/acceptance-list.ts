import { computed, signal } from '@angular/core';
import { SupervisionKindService } from '../data-access/supervision-kind.service';
import { SupervisionDocument } from '../data-access/supervision.models';
import { PagedList } from './paged-list';

/** قائمة نوع من وثائق الاستلام ببحثها وفلاتر النوع والحالة والفرع. تُنشأ كحقل في المكوّن، وترسمها `app-acceptance-list` */
export class AcceptanceList<T extends { document: SupervisionDocument }> {
  readonly search = signal('');
  /** لتبويب يجمع أكثر من نوع */
  readonly kind = signal(0);
  readonly status = signal(0);
  readonly branchId = signal(0);
  private filter = computed(() => ({
    search: this.search().trim() || null,
    kind: this.kind() || null,
    status: this.status() || null,
    branchId: this.branchId() || null,
  }));
  readonly hasFilter = computed(() => Object.values(this.filter()).some((v) => v !== null));
  readonly list: PagedList<T>;

  /** `scope` = ما يحصر القائمة من خارج فلاترها (عقد صفحته)، ولا يمسحه «مسح الفلاتر» */
  constructor(
    service: Pick<SupervisionKindService<T, never>, 'list'>,
    scope: () => object = () => ({}),
  ) {
    this.list = new PagedList<T>({
      filter: () => ({ ...this.filter(), ...scope() }),
      fetch: (q) => service.list(q),
    });
  }

  clear() {
    this.search.set('');
    this.kind.set(0);
    this.status.set(0);
    this.branchId.set(0);
  }
}
