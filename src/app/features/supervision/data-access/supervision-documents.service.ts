import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import {
  SupervisionDocument,
  SupervisionDocumentFilter,
  SupervisionDocumentInput,
  SupervisionDocumentPrint,
  SupervisionReasonInput,
} from './supervision.models';

const BASE = '/SupervisionDocuments';

/**
 * وثائق الموقع: مسودة ← صورة الورقة الموقّعة ← أرشفة، ووثائق الاستلام: مسودة ← تواقيع إلكترونية ← أرشفة. الإرسال والأرشفة
 * والإعادة إلى مسودة وبيانات الطباعة مشتركة لكل الأنواع (ومنها الزيارة والحصر والمواد)
 */
@Injectable({ providedIn: 'root' })
export class SupervisionDocumentsService {
  private api = inject(ApiService);

  list(filter: SupervisionDocumentFilter = {}) {
    return this.api.get<PagedResult<SupervisionDocument>>(`${BASE}/GetAll` + query(filter));
  }
  get(id: number) {
    return this.api.get<SupervisionDocument>(`${BASE}/Get/${id}`);
  }
  create(body: SupervisionDocumentInput) {
    return this.api.post<SupervisionDocument>(`${BASE}/Create`, body);
  }
  update(id: number, body: SupervisionDocumentInput) {
    return this.api.put<SupervisionDocument>(`${BASE}/Update/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${BASE}/Delete/${id}`);
  }
  /** تجمَّد أرقامها وتُنشأ تواقيعها بترتيبها */
  submit(id: number, rowVersion: string) {
    return this.api.put<SupervisionDocument>(`${BASE}/Submit/${id}`, { rowVersion });
  }
  /** المشترك في مطبوعات كل الأنواع: الترويسة وبيانات المشروع والتواقيع بصورها */
  print(id: number) {
    return this.api.get<SupervisionDocumentPrint>(`${BASE}/Print/${id}`);
  }
  archive(id: number, rowVersion: string) {
    return this.api.put<SupervisionDocument>(`${BASE}/Archive/${id}`, { rowVersion });
  }
  returnToDraft(id: number, body: SupervisionReasonInput) {
    return this.api.put<SupervisionDocument>(`${BASE}/ReturnToDraft/${id}`, body);
  }
}
