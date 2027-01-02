import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@env/environment';
import { query } from '@core/http/query';
import { PagedResult } from '@core/models/paged-result.model';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/services/auth.service';
import { streamDownload } from '@core/utils/stream-download';
import {
  SupervisionActivityLog,
  SupervisionAttachment,
  SupervisionAttachmentInput,
  SupervisionOwner,
} from './supervision.models';

const ATTACHMENTS = '/SupervisionAttachments';
const LOGS = '/SupervisionActivityLogs';

/** مرفقات سجلات الإشراف (مشروع، عقد، مقاول، كفالة، وثيقة) وسجل نشاطها */
@Injectable({ providedIn: 'root' })
export class SupervisionRecordsService {
  private api = inject(ApiService);
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  attachments(ownerType: SupervisionOwner, ownerId: number) {
    return this.api.get<SupervisionAttachment[]>(
      `${ATTACHMENTS}/ByOwner` + query({ ownerType, ownerId }),
    );
  }
  /** ملف واحد لكل طلب؛ المعرّفات في العنوان كي يفحص الخادم الصلاحية قبل استقبال أي بايت */
  upload(
    ownerType: SupervisionOwner,
    ownerId: number,
    file: File,
    meta: SupervisionAttachmentInput,
  ) {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<SupervisionAttachment>(
      `${environment.apiUrl}${ATTACHMENTS}/Upload` + query({ ownerType, ownerId, ...meta }),
      form,
      { reportProgress: true, observe: 'events' },
    );
  }
  updateAttachment(id: number, body: SupervisionAttachmentInput) {
    return this.api.put<SupervisionAttachment>(`${ATTACHMENTS}/Update/${id}`, body);
  }
  removeAttachment(id: number) {
    return this.api.delete<{ message: string }>(`${ATTACHMENTS}/Delete/${id}`);
  }
  attachmentBlob(id: number) {
    return this.api.getBlob(`${ATTACHMENTS}/Get/${id}`);
  }
  downloadAttachment(
    file: Pick<SupervisionAttachment, 'id' | 'fileName'>,
    onProgress?: (received: number, total: number | null) => void,
    signal?: AbortSignal,
  ) {
    return streamDownload(`${environment.apiUrl}${ATTACHMENTS}/Get/${file.id}?download=true`, {
      fileName: file.fileName,
      token: this.auth.getToken(),
      signal,
      onProgress,
    });
  }

  projectLog(projectId: number, page: number, pageSize: number) {
    return this.api.get<PagedResult<SupervisionActivityLog>>(
      `${LOGS}/ByProject/${projectId}` + query({ page, pageSize }),
    );
  }
  /** يلزم معها حق عرض الوثيقة نفسها */
  documentLog(documentId: number, page: number, pageSize: number) {
    return this.api.get<PagedResult<SupervisionActivityLog>>(
      `${LOGS}/ByDocument/${documentId}` + query({ page, pageSize }),
    );
  }
  contractorLog(contractorId: number, page: number, pageSize: number) {
    return this.api.get<PagedResult<SupervisionActivityLog>>(
      `${LOGS}/ByContractor/${contractorId}` + query({ page, pageSize }),
    );
  }
}
