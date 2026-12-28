import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import {
  SupervisionContractor,
  SupervisionContractorBrief,
  SupervisionContractorFilter,
  SupervisionContractorInput,
  SupervisionContractorStatusInput,
} from './supervision.models';

const BASE = '/SupervisionContractors';

/** المقاولون والاستشاريون والمزوّدون: سجل واحد مشترك بين كل الأفرع */
@Injectable({ providedIn: 'root' })
export class SupervisionContractorsService {
  private api = inject(ApiService);

  list(filter: SupervisionContractorFilter = {}) {
    return this.api.get<PagedResult<SupervisionContractor>>(`${BASE}/GetAll` + query(filter));
  }
  get(id: number) {
    return this.api.get<SupervisionContractor>(`${BASE}/Get/${id}`);
  }
  /** قائمة الاختيار في نموذج العقد (50 على الأكثر): غير المؤهل يظهر بسببه ولا يُختار */
  options(search: string) {
    return this.api.get<SupervisionContractorBrief[]>(`${BASE}/Options` + query({ search }));
  }
  create(body: SupervisionContractorInput) {
    return this.api.post<SupervisionContractor>(`${BASE}/Create`, body);
  }
  update(id: number, body: SupervisionContractorInput) {
    return this.api.put<SupervisionContractor>(`${BASE}/Update/${id}`, body);
  }
  changeStatus(id: number, body: SupervisionContractorStatusInput) {
    return this.api.put<SupervisionContractor>(`${BASE}/Status/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${BASE}/Delete/${id}`);
  }
}
