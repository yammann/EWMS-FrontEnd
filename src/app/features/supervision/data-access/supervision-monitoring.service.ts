import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import {
  SupervisionContractingDashboard,
  SupervisionIndicatorFilter,
  SupervisionIndicators,
  SupervisionWaiting,
  SupervisionWaitingFilter,
} from './supervision.models';

const BASE = '/SupervisionDashboards';

/** متابعة التعاقد، قراءة فقط: اللوحة كما هي الآن، والمعاملات المنتظرة، ومؤشرات فترة. branchId لنظرة المؤسسة وحدها */
@Injectable({ providedIn: 'root' })
export class SupervisionMonitoringService {
  private api = inject(ApiService);

  /** days: مدى المواعيد والكفالات القريبة، من 1 إلى 365 */
  contracting(filter: { branchId?: number | null; days?: number | null } = {}) {
    return this.api.get<SupervisionContractingDashboard>(`${BASE}/Contracting` + query(filter));
  }
  /** الأقدم انتظاراً أولاً */
  waiting(filter: SupervisionWaitingFilter = {}) {
    return this.api.get<PagedResult<SupervisionWaiting>>(`${BASE}/Waiting` + query(filter));
  }
  indicators(filter: SupervisionIndicatorFilter = {}) {
    return this.api.get<SupervisionIndicators>(`${BASE}/Indicators` + query(filter));
  }
  requestingParties(branchId?: number | null) {
    return this.api.get<string[]>(`${BASE}/RequestingParties` + query({ branchId }));
  }
}
