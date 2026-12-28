import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { ApiService } from '@core/services/api.service';
import {
  SupervisionExecutingBranch,
  SupervisionExecutingBranchInput,
  SupervisionSettings,
  SupervisionSettingsInput,
} from './supervision.models';

/** إعدادات فرع الإشراف (الشروط المالية والمهل) وأفرعه التنفيذية */
@Injectable({ providedIn: 'root' })
export class SupervisionSettingsService {
  private api = inject(ApiService);

  get(branchId?: number | null) {
    return this.api.get<SupervisionSettings>('/SupervisionSettings/Get' + query({ branchId }));
  }
  update(body: SupervisionSettingsInput) {
    return this.api.put<SupervisionSettings>('/SupervisionSettings/Update', body);
  }

  createExecutingBranch(body: SupervisionExecutingBranchInput) {
    return this.api.post<SupervisionExecutingBranch>('/SupervisionExecutingBranches/Create', body);
  }
  updateExecutingBranch(id: number, body: SupervisionExecutingBranchInput) {
    return this.api.put<SupervisionExecutingBranch>(
      `/SupervisionExecutingBranches/Update/${id}`,
      body,
    );
  }
  removeExecutingBranch(id: number) {
    return this.api.delete<{ message: string }>(`/SupervisionExecutingBranches/Delete/${id}`);
  }
}
