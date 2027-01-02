import { Injectable, inject } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { SupervisionKindService } from './supervision-kind.service';
import {
  SupervisionChangeForm,
  SupervisionChangePreview,
  SupervisionContractAnnex,
  SupervisionContractAnnexInput,
  SupervisionContractChange,
  SupervisionContractChangeInput,
  SupervisionWarning,
  SupervisionWarningInput,
} from './supervision.models';

const CHANGES = '/SupervisionContractChanges';

/** أوامر التغيير (20) */
@Injectable({ providedIn: 'root' })
export class SupervisionChangesService extends SupervisionKindService<
  SupervisionContractChange,
  SupervisionContractChangeInput
> {
  protected readonly base = CHANGES;

  /** ما يحتاجه النموذج من العقد، ولو لم يملك كاتبه عرض العقود */
  form(contractId: number) {
    return this.api.get<SupervisionChangeForm>(`${CHANGES}/Form/${contractId}`);
  }
  /** أثر النموذج بلا حفظ */
  preview(body: SupervisionContractChangeInput) {
    return this.api.post<SupervisionChangePreview>(`${CHANGES}/Preview`, body);
  }
}

/** ملاحق العقود (21): واحد لكل أمر، ولا قائمة خاصة بها */
@Injectable({ providedIn: 'root' })
export class SupervisionAnnexesService {
  private api = inject(ApiService);

  get(id: number) {
    return this.api.get<SupervisionContractAnnex>(`${CHANGES}/Annexes/Get/${id}`);
  }
  create(body: SupervisionContractAnnexInput) {
    return this.api.post<SupervisionContractAnnex>(`${CHANGES}/Annexes/Create`, body);
  }
  update(id: number, body: SupervisionContractAnnexInput) {
    return this.api.put<SupervisionContractAnnex>(`${CHANGES}/Annexes/Update/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${CHANGES}/Annexes/Delete/${id}`);
  }
}

/** إنذارات المقاولين (22) */
@Injectable({ providedIn: 'root' })
export class SupervisionWarningsService extends SupervisionKindService<
  SupervisionWarning,
  SupervisionWarningInput
> {
  protected readonly base = '/SupervisionWarnings';
}
