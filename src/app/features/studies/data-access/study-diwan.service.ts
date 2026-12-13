import { Injectable, inject } from '@angular/core';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import {
  StudyDiwanDecision,
  StudyDiwanFilter,
  StudyDiwanInput,
  StudyDiwanRevision,
  StudyDiwanTransaction,
} from './studies.models';

const BASE = '/StudyDiwanTransactions';

/**
 * معاملات الديوان: الديوان يسجّل الصادر والرد المركزي وصورة كتابه (مرفق عادي، ownerType 14) ويرسل؛ رئيس الفرع يحيل
 * بموافقة أو برفض أو يعيد؛ مدير المشاريع يختار تعديل الرد بعد الرفض، أو يصدر أمر البدء بعد الموافقة.
 */
@Injectable({ providedIn: 'root' })
export class StudyDiwanService {
  private api = inject(ApiService);

  list(filter: StudyDiwanFilter = {}) {
    return this.api.get<PagedResult<StudyDiwanTransaction>>(`${BASE}/GetAll` + query(filter));
  }
  get(id: number) {
    return this.api.get<StudyDiwanTransaction>(`${BASE}/Get/${id}`);
  }
  create(body: StudyDiwanInput) {
    return this.api.post<StudyDiwanTransaction>(`${BASE}/Create`, body);
  }
  update(id: number, body: StudyDiwanInput) {
    return this.api.put<StudyDiwanTransaction>(`${BASE}/Update/${id}`, body);
  }
  remove(id: number) {
    return this.api.delete<{ message: string }>(`${BASE}/Delete/${id}`);
  }
  submit(id: number) {
    return this.api.put<StudyDiwanTransaction>(`${BASE}/Submit/${id}`, {});
  }
  refer(id: number, centralDecision: StudyDiwanDecision, note: string, rowVersion: string) {
    return this.api.put<StudyDiwanTransaction>(`${BASE}/Refer/${id}`, {
      centralDecision,
      note: note.trim() || null,
      rowVersion,
    });
  }
  returnToDiwan(id: number, reason: string, rowVersion: string) {
    return this.api.put<StudyDiwanTransaction>(`${BASE}/Return/${id}`, {
      reason: reason.trim(),
      rowVersion,
    });
  }
  requestRevision(id: number, kind: StudyDiwanRevision, reason: string, rowVersion: string) {
    return this.api.put<StudyDiwanTransaction>(`${BASE}/RequestRevision/${id}`, {
      kind,
      reason: reason.trim(),
      rowVersion,
    });
  }
  cancel(id: number, reason: string) {
    return this.api.put<StudyDiwanTransaction>(`${BASE}/Cancel/${id}`, { reason: reason.trim() });
  }
}
