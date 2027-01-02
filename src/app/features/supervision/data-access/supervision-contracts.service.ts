import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import { excelForm } from './supervision-boqs.service';
import {
  SupervisionContract,
  SupervisionContractCertifyInput,
  SupervisionContractChecklist,
  SupervisionContractChecklistInput,
  SupervisionContractFilter,
  SupervisionContractInput,
  SupervisionContractSignInput,
  SupervisionGuarantee,
  SupervisionGuaranteeDecisionInput,
  SupervisionGuaranteeFilter,
  SupervisionGuaranteeInput,
  SupervisionItemsImportReport,
  SupervisionReasonInput,
} from './supervision.models';

const CONTRACTS = '/SupervisionContracts';
const GUARANTEES = '/SupervisionGuarantees';

/** عمليات بسبب إلزامي على العقد: مسارها في الخادم */
export type ContractReasonAction = 'ReturnToPreparation' | 'Cancel' | 'Terminate';

/** عقود الإشراف (إعداد ← توقيع ← تصديق؛ والمباشرة والانتهاء من أرشفة وثيقتيهما) وتأميناتها */
@Injectable({ providedIn: 'root' })
export class SupervisionContractsService {
  private api = inject(ApiService);

  list(filter: SupervisionContractFilter = {}) {
    return this.api.get<PagedResult<SupervisionContract>>(`${CONTRACTS}/GetAll` + query(filter));
  }
  get(id: number) {
    return this.api.get<SupervisionContract>(`${CONTRACTS}/Get/${id}`);
  }
  create(body: SupervisionContractInput) {
    return this.api.post<SupervisionContract>(`${CONTRACTS}/Create`, body);
  }
  update(id: number, body: SupervisionContractInput) {
    return this.api.put<SupervisionContract>(`${CONTRACTS}/Update/${id}`, body);
  }
  importItems(id: number, file: File, dryRun: boolean) {
    return this.api.post<SupervisionItemsImportReport>(
      `${CONTRACTS}/ImportItems/${id}` + query({ dryRun }),
      excelForm(file),
    );
  }
  sign(id: number, body: SupervisionContractSignInput) {
    return this.api.put<SupervisionContract>(`${CONTRACTS}/Sign/${id}`, body);
  }
  /** عقد بالدولار: قبل التوقيع وبعده (canSetExchangeRate) */
  setExchangeRate(id: number, body: { usdToSypRate: number; rowVersion: string }) {
    return this.api.put<SupervisionContract>(`${CONTRACTS}/ExchangeRate/${id}`, body);
  }
  certify(id: number, body: SupervisionContractCertifyInput) {
    return this.api.put<SupervisionContract>(`${CONTRACTS}/Certify/${id}`, body);
  }
  withReason(id: number, action: ContractReasonAction, body: SupervisionReasonInput) {
    return this.api.put<SupervisionContract>(`${CONTRACTS}/${action}/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${CONTRACTS}/Delete/${id}`);
  }

  /** بطاقة التحقق من مستندات المقاول قبل توقيع العقد */
  checklist(id: number) {
    return this.api.get<SupervisionContractChecklist>(`${CONTRACTS}/Checklist/${id}`);
  }
  saveChecklist(id: number, body: SupervisionContractChecklistInput) {
    return this.api.put<SupervisionContractChecklist>(`${CONTRACTS}/Checklist/${id}`, body);
  }

  // ─────────── التأمينات والكفالات ───────────
  guarantees(filter: SupervisionGuaranteeFilter = {}) {
    return this.api.get<PagedResult<SupervisionGuarantee>>(`${GUARANTEES}/GetAll` + query(filter));
  }
  guarantee(id: number) {
    return this.api.get<SupervisionGuarantee>(`${GUARANTEES}/Get/${id}`);
  }
  createGuarantee(body: SupervisionGuaranteeInput) {
    return this.api.post<SupervisionGuarantee>(`${GUARANTEES}/Create`, body);
  }
  updateGuarantee(id: number, body: SupervisionGuaranteeInput) {
    return this.api.put<SupervisionGuarantee>(`${GUARANTEES}/Update/${id}`, body);
  }
  decideGuarantee(id: number, body: SupervisionGuaranteeDecisionInput) {
    return this.api.put<SupervisionGuarantee>(`${GUARANTEES}/Decide/${id}`, body);
  }
  removeGuarantee(id: number) {
    return this.api.delete<{ message: string }>(`${GUARANTEES}/Delete/${id}`);
  }
}
