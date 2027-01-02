import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { User } from '@core/models/ewms.models';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import {
  SupervisionDecisionInput,
  SupervisionDocument,
  SupervisionPendingApproval,
} from './supervision.models';

/** التوقيع الإلكتروني على وثائق الاستلام: ما ينتظرني، وقراري (بالمنصب أو بعضوية لجنة) */
@Injectable({ providedIn: 'root' })
export class SupervisionApprovalsService {
  private api = inject(ApiService);

  /** الأقدم انتظاراً أولاً؛ والوثيقة نفسها قد تأتي مرتين لمن له صفتان */
  pending(filter: { page?: number; pageSize?: number } = {}) {
    return this.api.get<PagedResult<SupervisionPendingApproval>>(
      '/SupervisionApprovals/Pending' + query(filter),
    );
  }
  /** حسابي، ومنه هل حفظت توقيعاً؛ متاح لكل مستخدم */
  me() {
    return this.api.get<User>('/Auth/Me');
  }
  decide(signatureId: number, body: SupervisionDecisionInput) {
    return this.api.put<SupervisionDocument>(`/SupervisionApprovals/Decide/${signatureId}`, body);
  }
}
