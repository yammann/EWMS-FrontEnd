import { Injectable, inject, signal } from '@angular/core';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from './api.service';

/** عدد وثائق الإشراف التي تنتظر توقيع المستخدم الآن: شارة رابط «بانتظار توقيعي» في القائمة الجانبية */
@Injectable({ providedIn: 'root' })
export class SigningQueueService {
  private api = inject(ApiService);
  readonly count = signal(0);

  /** يُقرأ صامتاً: تعذّره يُبقي العدد السابق */
  refresh() {
    this.api
      .get<PagedResult<unknown>>('/SupervisionApprovals/Pending?page=1&pageSize=1')
      .subscribe({ next: (r) => this.count.set(r.totalCount), error: () => undefined });
  }
}
