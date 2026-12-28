import { inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import { SupervisionDocumentFilter } from './supervision.models';

/**
 * مسارات نوع من وثائق الاستلام، وهي نمط واحد في الخادم: القائمة والتفاصيل والإضافة والتعديل والحذف. والإرسال والأرشفة
 * والإعادة إلى مسودة مشتركة لكل الأنواع في SupervisionDocumentsService.
 */
export abstract class SupervisionKindService<T, TInput> {
  protected api = inject(ApiService);
  protected abstract readonly base: string;

  list(filter: SupervisionDocumentFilter = {}) {
    return this.api.get<PagedResult<T>>(`${this.base}/GetAll` + query(filter));
  }
  get(id: number) {
    return this.api.get<T>(`${this.base}/Get/${id}`);
  }
  create(body: TInput) {
    return this.api.post<T>(`${this.base}/Create`, body);
  }
  update(id: number, body: TInput) {
    return this.api.put<T>(`${this.base}/Update/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${this.base}/Delete/${id}`);
  }
}
