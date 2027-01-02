import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import { excelForm } from './supervision-boqs.service';
import { SupervisionKindService } from './supervision-kind.service';
import {
  SupervisionBid,
  SupervisionBidEvaluationInput,
  SupervisionBidInput,
  SupervisionBidPriceInput,
  SupervisionBidWithdrawInput,
  SupervisionComplaint,
  SupervisionComplaintDecisionInput,
  SupervisionComplaintFilter,
  SupervisionComplaintInput,
  SupervisionContract,
  SupervisionItemsImportReport,
  SupervisionReasonInput,
  SupervisionTender,
  SupervisionTenderAnnounceInput,
  SupervisionTenderAward,
  SupervisionTenderAwardInput,
  SupervisionTenderDefaults,
  SupervisionTenderExtendInput,
  SupervisionTenderFilter,
  SupervisionTenderInput,
  SupervisionTenderSecretValueInput,
  SupervisionTenderSession,
  SupervisionTenderSessionInput,
  SupervisionDocumentPick,
} from './supervision.models';

const TENDERS = '/SupervisionTenders';
const BIDS = '/SupervisionBids';
const COMPLAINTS = '/SupervisionComplaints';

/** خطوة بلا بيانات سوى الإصدار الذي رآه المستخدم: مسارها في الخادم */
export type TenderStep = 'Approve' | 'StartOpening' | 'OpenFinancial';
/** خطوة بسبب إلزامي */
export type TenderReasonAction = 'ReturnToDraft' | 'Fail' | 'Cancel' | 'WinnerWithdrew';

/** عمليات التعاقد: من الطلب إلى الترسية وعقدها. كل خطوة تعيد العملية بحالتها الجديدة */
@Injectable({ providedIn: 'root' })
export class SupervisionTendersService {
  private api = inject(ApiService);

  list(filter: SupervisionTenderFilter = {}) {
    return this.api.get<PagedResult<SupervisionTender>>(`${TENDERS}/GetAll` + query(filter));
  }
  get(id: number) {
    return this.api.get<SupervisionTender>(`${TENDERS}/Get/${id}`);
  }
  defaults(projectId: number, path: number) {
    return this.api.get<SupervisionTenderDefaults>(
      `${TENDERS}/Defaults` + query({ projectId, path }),
    );
  }
  create(body: SupervisionTenderInput) {
    return this.api.post<SupervisionTender>(`${TENDERS}/Create`, body);
  }
  update(id: number, body: SupervisionTenderInput) {
    return this.api.put<SupervisionTender>(`${TENDERS}/Update/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${TENDERS}/Delete/${id}`);
  }
  step(id: number, step: TenderStep, rowVersion: string) {
    return this.api.put<SupervisionTender>(`${TENDERS}/${step}/${id}`, { rowVersion });
  }
  withReason(id: number, action: TenderReasonAction, body: SupervisionReasonInput) {
    return this.api.put<SupervisionTender>(`${TENDERS}/${action}/${id}`, body);
  }
  announce(id: number, body: SupervisionTenderAnnounceInput) {
    return this.api.put<SupervisionTender>(`${TENDERS}/Announce/${id}`, body);
  }
  extend(id: number, body: SupervisionTenderExtendInput) {
    return this.api.put<SupervisionTender>(`${TENDERS}/Extend/${id}`, body);
  }
  secretValue(id: number, body: SupervisionTenderSecretValueInput) {
    return this.api.put<SupervisionTender>(`${TENDERS}/SecretValue/${id}`, body);
  }
  /** يعيد العملية الجديدة */
  retender(id: number, rowVersion: string) {
    return this.api.post<SupervisionTender>(`${TENDERS}/Retender/${id}`, { rowVersion });
  }
  /** يعيد العقد، قيد الإعداد */
  createContract(id: number, rowVersion: string, usdToSypRate: number | null = null) {
    return this.api.post<SupervisionContract>(`${TENDERS}/CreateContract/${id}`, {
      rowVersion,
      usdToSypRate,
    });
  }
  /** ملف البنود المطروحة: للمقاولين، ولاستيراد الأسعار بعد تعبئته */
  exportItems(id: number) {
    return this.api.getBlob(`${TENDERS}/ExportItems/${id}`);
  }
}

/** عروض المقاولين: سجل الاستلام، ثم الوثائق والفني، ثم المغلف المالي */
@Injectable({ providedIn: 'root' })
export class SupervisionBidsService {
  private api = inject(ApiService);

  get(id: number) {
    return this.api.get<SupervisionBid>(`${BIDS}/Get/${id}`);
  }
  create(body: SupervisionBidInput) {
    return this.api.post<SupervisionBid>(`${BIDS}/Create`, body);
  }
  update(id: number, body: SupervisionBidInput) {
    return this.api.put<SupervisionBid>(`${BIDS}/Update/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${BIDS}/Delete/${id}`);
  }
  withdraw(id: number, body: SupervisionBidWithdrawInput) {
    return this.api.put<SupervisionBid>(`${BIDS}/Withdraw/${id}`, body);
  }
  evaluate(id: number, step: 'Documents' | 'Technical', body: SupervisionBidEvaluationInput) {
    return this.api.put<SupervisionBid>(`${BIDS}/Evaluate${step}/${id}`, body);
  }
  price(id: number, body: SupervisionBidPriceInput) {
    return this.api.put<SupervisionBid>(`${BIDS}/Price/${id}`, body);
  }
  importPrices(id: number, file: File, dryRun: boolean) {
    return this.api.post<SupervisionItemsImportReport>(
      `${BIDS}/ImportPrices/${id}` + query({ dryRun }),
      excelForm(file),
    );
  }
}

/** محاضر جلسات الفض (62) */
@Injectable({ providedIn: 'root' })
export class SupervisionTenderSessionsService extends SupervisionKindService<
  SupervisionTenderSession,
  SupervisionTenderSessionInput
> {
  protected readonly base = '/SupervisionTenderSessions';

  /** قرارات لجنة مرحلة العملية الجارية؛ الافتراضي منها ما يسري اليوم */
  committees(tenderId: number) {
    return this.api.get<SupervisionDocumentPick[]>(`${this.base}/Committees/${tenderId}`);
  }
}

/** كتب اعتماد الترسية (63) */
@Injectable({ providedIn: 'root' })
export class SupervisionTenderAwardsService extends SupervisionKindService<
  SupervisionTenderAward,
  SupervisionTenderAwardInput
> {
  protected readonly base = '/SupervisionTenderAwards';
}

/** تظلمات العارضين */
@Injectable({ providedIn: 'root' })
export class SupervisionComplaintsService {
  private api = inject(ApiService);

  list(filter: SupervisionComplaintFilter = {}) {
    return this.api.get<PagedResult<SupervisionComplaint>>(`${COMPLAINTS}/GetAll` + query(filter));
  }
  create(body: SupervisionComplaintInput) {
    return this.api.post<SupervisionComplaint>(`${COMPLAINTS}/Create`, body);
  }
  update(id: number, body: SupervisionComplaintInput) {
    return this.api.put<SupervisionComplaint>(`${COMPLAINTS}/Update/${id}`, body);
  }
  decide(id: number, body: SupervisionComplaintDecisionInput) {
    return this.api.put<SupervisionComplaint>(`${COMPLAINTS}/Decide/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${COMPLAINTS}/Delete/${id}`);
  }
}
