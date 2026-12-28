import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import {
  SupervisionFinding,
  SupervisionFindingFilter,
  SupervisionReasonInput,
  SupervisionVisit,
  SupervisionVisitFilter,
  SupervisionVisitInput,
  SupervisionVisitResultsInput,
  SupervisionVisitSheet,
} from './supervision.models';

const BASE = '/SupervisionVisits';

/** الزيارات الميدانية: تُسجَّل قبل الخروج، تُطبع ورقتها، ثم تُدخل نتائجها بعد العودة؛ والملاحظات تُرحَّل بينها حتى تُغلق */
@Injectable({ providedIn: 'root' })
export class SupervisionVisitsService {
  private api = inject(ApiService);

  list(filter: SupervisionVisitFilter = {}) {
    return this.api.get<PagedResult<SupervisionVisit>>(`${BASE}/GetAll` + query(filter));
  }
  get(id: number) {
    return this.api.get<SupervisionVisit>(`${BASE}/Get/${id}`);
  }
  sheet(id: number) {
    return this.api.get<SupervisionVisitSheet>(`${BASE}/Sheet/${id}`);
  }
  create(body: SupervisionVisitInput) {
    return this.api.post<SupervisionVisit>(`${BASE}/Create`, body);
  }
  update(id: number, body: SupervisionVisitInput) {
    return this.api.put<SupervisionVisit>(`${BASE}/Update/${id}`, body);
  }
  saveResults(id: number, body: SupervisionVisitResultsInput) {
    return this.api.put<SupervisionVisit>(`${BASE}/Results/${id}`, body);
  }
  cancel(id: number, body: SupervisionReasonInput) {
    return this.api.put<SupervisionVisit>(`${BASE}/Cancel/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${BASE}/Delete/${id}`);
  }

  findings(filter: SupervisionFindingFilter = {}) {
    return this.api.get<PagedResult<SupervisionFinding>>(
      '/SupervisionFindings/GetAll' + query(filter),
    );
  }
  finding(id: number) {
    return this.api.get<SupervisionFinding>(`/SupervisionFindings/Get/${id}`);
  }
}
